document.addEventListener('DOMContentLoaded', async () => {
  const user = await requireAuth('patient');
  if (!user) return;

  renderNavbar('patient');

  const statsContainer = document.getElementById('patient-stats');
  const listContainer = document.getElementById('patient-appointments-list');
  const filterButtons = document.querySelectorAll('#patient-filter-pills .pill-btn');
  const verifyBanner = document.getElementById('payment-verify-banner');

  let activeStatus = 'all';
  let allAppointments = [];

  function renderStats(appointments) {
    const total = appointments.length;
    const pending = appointments.filter((a) => a.status === 'pending').length;
    const confirmed = appointments.filter((a) => a.status === 'confirmed').length;
    const completed = appointments.filter((a) => a.status === 'completed').length;

    statsContainer.innerHTML = `
      <div class="stat-card">
        <div class="stat-label">Total Bookings</div>
        <div class="stat-value">${total}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Pending Approval</div>
        <div class="stat-value">${pending}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Confirmed Visits</div>
        <div class="stat-value">${confirmed}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Completed</div>
        <div class="stat-value">${completed}</div>
      </div>
    `;
  }

  function renderAppointments() {
    const filtered =
      activeStatus === 'all'
        ? allAppointments
        : allAppointments.filter((a) => a.status === activeStatus);

    if (filtered.length === 0) {
      listContainer.innerHTML = `
        <div class="empty-state">
          <p><strong>No ${activeStatus === 'all' ? '' : escapeHtml(activeStatus) + ' '}appointments yet</strong></p>
          <p class="muted" style="margin: 6px 0 14px;">Browse our specialists to schedule a consultation.</p>
          <a href="/index.html" class="btn btn-primary btn-sm">Find a Doctor</a>
        </div>
      `;
      return;
    }

    listContainer.innerHTML = filtered
      .map((appt) => {
        const canCancel = appt.status === 'pending' || appt.status === 'confirmed';
        return `
          <article class="card">
            <div class="appointment-row">
              <div>
                <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
                  <h3>${escapeHtml(appt.doctor_name)}</h3>
                  <span class="specialty-tag">${escapeHtml(appt.doctor_specialty)}</span>
                  <span class="badge badge-${escapeHtml(appt.status)}">${escapeHtml(appt.status)}</span>
                  ${
                    appt.payment_status === 'PAID'
                      ? `<span class="badge badge-completed">Paid &#8377;${Number(appt.paid_amount || appt.consultation_fee).toFixed(0)}</span>`
                      : ''
                  }
                </div>
                <p class="muted" style="margin-top: 6px;">
                  <strong>When:</strong> ${escapeHtml(formatReadableDate(appt.appointment_date))} at
                  <strong>${escapeHtml(formatTime12h(appt.time_slot))}</strong>
                  &bull; Fee: &#8377;${Number(appt.consultation_fee).toFixed(0)}
                  ${appt.payment_order_id ? ` &bull; Order: <code>${escapeHtml(appt.payment_order_id)}</code>` : ''}
                </p>
                <p style="margin-top: 8px; font-size: 0.92rem;">
                  <strong>Reason:</strong> ${escapeHtml(appt.reason)}
                </p>
                ${
                  appt.doctor_notes
                    ? `<p class="alert alert-info" style="margin-top: 10px; margin-bottom: 0;">
                         <strong>Clinic Note:</strong> ${escapeHtml(appt.doctor_notes)}
                       </p>`
                    : ''
                }
              </div>

              <div>
                ${
                  canCancel
                    ? `<button type="button" class="btn btn-danger btn-sm cancel-appt-btn" data-id="${appt.id}">
                         Cancel Appointment
                       </button>`
                    : ''
                }
              </div>
            </div>
          </article>
        `;
      })
      .join('');

    listContainer.querySelectorAll('.cancel-appt-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!window.confirm('Are you sure you want to cancel this appointment?')) return;
        btn.disabled = true;
        try {
          await apiRequest(`/api/appointments/${btn.dataset.id}/cancel`, { method: 'PATCH' });
          showToast('Appointment cancelled.');
          await loadAppointments();
        } catch (err) {
          showToast(err.message, 'error');
          btn.disabled = false;
        }
      });
    });
  }

  async function loadAppointments() {
    listContainer.innerHTML = '<div class="empty-state">Loading your appointments...</div>';
    try {
      const res = await apiRequest('/api/appointments/my');
      allAppointments = res.data.appointments || [];
      renderStats(allAppointments);
      renderAppointments();
    } catch (err) {
      listContainer.innerHTML = `<div class="alert alert-danger">${escapeHtml(err.message)}</div>`;
    }
  }

  async function handleCashfreeReturn() {
    const params = new URLSearchParams(window.location.search);
    const orderId = params.get('order_id');
    if (!orderId) return;

    verifyBanner.className = 'alert alert-info';
    verifyBanner.textContent = `Verifying your Cashfree payment (${orderId})...`;

    try {
      const res = await apiRequest('/api/payments/verify', {
        method: 'POST',
        body: JSON.stringify({ order_id: orderId }),
      });

      if (res.data?.paid) {
        verifyBanner.className = 'alert alert-info';
        verifyBanner.textContent = `Payment confirmed (Order ${orderId})! Your appointment has been booked and a confirmation email has been sent.`;
        showToast('Payment confirmed & appointment booked!');
      } else {
        verifyBanner.className = 'alert alert-warning';
        verifyBanner.textContent = `Payment was not completed (Status: ${res.data?.status || 'PENDING'}). No slot was charged or booked.`;
      }
    } catch (err) {
      verifyBanner.className = 'alert alert-danger';
      verifyBanner.textContent = err.message;
      showToast(err.message, 'error');
    } finally {
      window.history.replaceState({}, document.title, '/patient.html');
    }
  }

  filterButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      activeStatus = btn.dataset.status;
      filterButtons.forEach((b) => b.classList.toggle('active', b === btn));
      renderAppointments();
    });
  });

  await handleCashfreeReturn();
  await loadAppointments();
});
