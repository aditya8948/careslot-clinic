const nodemailer = require('nodemailer');
const config = require('../config/env');

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatTime12h(hhmm) {
  if (typeof hhmm !== 'string' || !hhmm.includes(':')) return hhmm || '';
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const period = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 || 12;
  return `${String(hour12).padStart(2, '0')}:${mStr} ${period}`;
}

function formatReadableDate(dateStr) {
  if (typeof dateStr !== 'string' || !dateStr.includes('-')) return dateStr || '';
  const [year, month, day] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(year, month - 1, day));
  return dt.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function renderEmailLayout({ title, badgeText, badgeColor, introHtml, detailsRows, footerText }) {
  const rowsHtml = detailsRows
    .map(
      ([label, value]) => `
        <tr>
          <td style="padding: 8px 12px; border-bottom: 1px solid #e2e8f0; color: #475569; font-weight: 600; width: 40%;">
            ${escapeHtml(label)}
          </td>
          <td style="padding: 8px 12px; border-bottom: 1px solid #e2e8f0; color: #0f172a;">
            ${escapeHtml(value)}
          </td>
        </tr>
      `
    )
    .join('');

  return `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; background: #f4f7f9; padding: 24px;">
      <div style="max-width: 560px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
        <div style="background: #0f766e; color: #ffffff; padding: 18px 24px;">
          <h2 style="margin: 0; font-size: 18px;">CareSlot Clinic</h2>
        </div>
        <div style="padding: 24px;">
          <span style="display: inline-block; padding: 4px 10px; border-radius: 999px; font-size: 12px; font-weight: 600; background: ${badgeColor.bg}; color: ${badgeColor.fg}; margin-bottom: 12px;">
            ${escapeHtml(badgeText)}
          </span>
          <h3 style="margin: 0 0 12px; color: #0f172a;">${escapeHtml(title)}</h3>
          <div style="color: #334155; font-size: 14px; line-height: 1.6; margin-bottom: 18px;">
            ${introHtml}
          </div>
          <table style="width: 100%; border-collapse: collapse; font-size: 14px; background: #f8fafc; border-radius: 8px;">
            ${rowsHtml}
          </table>
          <p style="margin: 18px 0 0; color: #64748b; font-size: 13px; line-height: 1.5;">
            ${escapeHtml(footerText)}
          </p>
        </div>
      </div>
    </div>
  `;
}

function createEmailService({
  mailer = nodemailer,
  emailConfig = config.email,
  logger = console,
} = {}) {
  let transporter = null;

  function isConfigured() {
    return Boolean(emailConfig?.host && emailConfig?.user && emailConfig?.pass);
  }

  function getTransporter() {
    if (!transporter) {
      transporter = mailer.createTransport({
        host: emailConfig.host,
        port: Number(emailConfig.port) || 587,
        secure: Boolean(emailConfig.secure),
        auth: {
          user: emailConfig.user,
          pass: emailConfig.pass,
        },
      });
    }
    return transporter;
  }

  async function sendEmail({ to, subject, text, html }) {
    if (!to) {
      return { sent: false, skipped: true, reason: 'Recipient email is missing.' };
    }
    if (!isConfigured()) {
      logger.warn('Email service is not configured. Skipping outgoing email.');
      return { sent: false, skipped: true, reason: 'Email configuration is incomplete.' };
    }

    const fromAddress = emailConfig.from || emailConfig.user;
    const info = await getTransporter().sendMail({
      from: `"CareSlot Clinic" <${fromAddress}>`,
      to,
      subject,
      text,
      html,
    });

    return { sent: true, messageId: info?.messageId || null };
  }

  async function sendAppointmentBookedEmail(appointment) {
    const readableDate = formatReadableDate(appointment.appointment_date);
    const readableTime = formatTime12h(appointment.time_slot);
    const fee =
      appointment.consultation_fee !== undefined
        ? `INR ${Number(appointment.consultation_fee).toFixed(0)}`
        : 'Standard Clinic Fee';

    const subject = `Appointment Booked - ${appointment.doctor_name} (${appointment.appointment_date})`;
    const text = [
      `Hello ${appointment.patient_name},`,
      '',
      `Your appointment (#${appointment.id}) has been booked successfully.`,
      `Doctor: ${appointment.doctor_name} (${appointment.doctor_specialty})`,
      `Date: ${readableDate}`,
      `Time Slot: ${readableTime}`,
      `Consultation Fee: ${fee}`,
      `Reason: ${appointment.reason}`,
      `Status: ${appointment.status}`,
      '',
      'You can track or manage your visit anytime from your CareSlot Patient Dashboard.',
    ].join('\n');

    const html = renderEmailLayout({
      title: 'Appointment Booked Successfully',
      badgeText: 'Booking Received',
      badgeColor: { bg: '#dcfce7', fg: '#15803d' },
      introHtml: `Hello <strong>${escapeHtml(appointment.patient_name)}</strong>, your appointment has been booked and is currently <strong>${escapeHtml(appointment.status)}</strong> confirmation from the clinic.`,
      detailsRows: [
        ['Booking ID', `#${appointment.id}`],
        ['Doctor', `${appointment.doctor_name} (${appointment.doctor_specialty})`],
        ['Date', readableDate],
        ['Time Slot', readableTime],
        ['Consultation Fee', fee],
        ['Reason', appointment.reason],
      ],
      footerText: 'You can view or manage your booking anytime in the CareSlot Clinic Patient Dashboard.',
    });

    return sendEmail({ to: appointment.patient_email, subject, text, html });
  }

  async function sendAppointmentCancelledByAdminEmail(appointment) {
    const readableDate = formatReadableDate(appointment.appointment_date);
    const readableTime = formatTime12h(appointment.time_slot);
    const noteText = appointment.doctor_notes || 'No additional remarks provided by the clinic.';

    const subject = `Appointment Cancelled - ${appointment.doctor_name} (${appointment.appointment_date})`;
    const text = [
      `Hello ${appointment.patient_name},`,
      '',
      `Your appointment (#${appointment.id}) has been cancelled by the clinic admin.`,
      `Doctor: ${appointment.doctor_name} (${appointment.doctor_specialty})`,
      `Scheduled Date: ${readableDate}`,
      `Time Slot: ${readableTime}`,
      `Clinic Note: ${noteText}`,
      '',
      'Please visit CareSlot Clinic to book another available slot.',
    ].join('\n');

    const html = renderEmailLayout({
      title: 'Appointment Cancelled by Clinic',
      badgeText: 'Cancelled',
      badgeColor: { bg: '#fee2e2', fg: '#dc2626' },
      introHtml: `Hello <strong>${escapeHtml(appointment.patient_name)}</strong>, we are writing to inform you that your scheduled appointment has been cancelled by the clinic administration.`,
      detailsRows: [
        ['Booking ID', `#${appointment.id}`],
        ['Doctor', `${appointment.doctor_name} (${appointment.doctor_specialty})`],
        ['Scheduled Date', readableDate],
        ['Time Slot', readableTime],
        ['Clinic Note', noteText],
      ],
      footerText: 'We apologize for any inconvenience. You can pick another available slot anytime on CareSlot Clinic.',
    });

    return sendEmail({ to: appointment.patient_email, subject, text, html });
  }

  return {
    isConfigured,
    sendEmail,
    sendAppointmentBookedEmail,
    sendAppointmentCancelledByAdminEmail,
  };
}

const defaultService = createEmailService();

module.exports = {
  ...defaultService,
  createEmailService,
};
