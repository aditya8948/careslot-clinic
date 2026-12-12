document.addEventListener('DOMContentLoaded', async () => {
  renderNavbar('home');

  const doctorsGrid = document.getElementById('doctors-grid');
  const specialtyFilters = document.getElementById('specialty-filters');
  const searchInput = document.getElementById('doctor-search');

  const modal = document.getElementById('booking-modal');
  const modalDoctorName = document.getElementById('modal-doctor-name');
  const modalDoctorMeta = document.getElementById('modal-doctor-meta');
  const modalRoleNotice = document.getElementById('modal-role-notice');
  const dateInput = document.getElementById('appointment-date');
  const slotsContainer = document.getElementById('slots-container');
  const slotsMessage = document.getElementById('slots-message');
  const slotDayLabel = document.getElementById('slot-day-label');
  const reasonInput = document.getElementById('visit-reason');
  const confirmBtn = document.getElementById('confirm-booking-btn');
  const bookingForm = document.getElementById('booking-form');

  let allSpecialtiesLoaded = false;
  let activeSpecialty = 'all';
  let selectedDoctor = null;
  let selectedSlot = null;
  let searchTimer = null;
  let paymentConfig = { enabled: false, mode: 'sandbox' };

  function getInitials(name) {
    return String(name || 'DR')
      .replace(/^Dr\.?\s+/i, '')
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || '')
      .join('');
  }

  function renderSpecialtyPills(specialties) {
    const items = ['all', ...specialties];
    specialtyFilters.innerHTML = items
      .map(
        (spec) => `
          <button
            type="button"
            class="pill-btn ${activeSpecialty === spec ? 'active' : ''}"
            data-specialty="${escapeHtml(spec)}"
          >
            ${spec === 'all' ? 'All Specialties' : escapeHtml(spec)}
          </button>
        `
      )
      .join('');

    specialtyFilters.querySelectorAll('.pill-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeSpecialty = btn.dataset.specialty;
        renderSpecialtyPills(specialties);
        loadDoctors();
      });
    });
  }

  function renderDoctors(doctors) {
    if (doctors.length === 0) {
      doctorsGrid.innerHTML = `
        <div class="empty-state" style="grid-column: 1 / -1;">
          <p><strong>No doctors found</strong></p>
          <p class="muted" style="margin-top: 6px;">Try clearing your search or switching specialty filters.</p>
        </div>
      `;
      return;
    }

    doctorsGrid.innerHTML = doctors
      .map(
        (doc) => `
        <article class="card doctor-card">
          <div>
            <div class="doctor-header">
              <div class="avatar">${escapeHtml(getInitials(doc.name))}</div>
              <div>
                <span class="specialty-tag">${escapeHtml(doc.specialty)}</span>
                <h3>${escapeHtml(doc.name)}</h3>
                <p class="muted">${escapeHtml(doc.qualification)} &bull; ${Number(doc.experience_years)} yrs exp</p>
              </div>
            </div>
            <p class="muted" style="margin-top: 12px;">
              ${escapeHtml(doc.bio || 'Experienced specialist available for clinic consultations.')}
            </p>
          </div>

          <div>
            <div class="doctor-meta" style="margin-bottom: 12px;">
              <div>
                <strong>Working Days</strong>
                ${escapeHtml(doc.available_days)}
              </div>
              <div>
                <strong>Hours (${Number(doc.slot_duration_mins)}m)</strong>
                ${escapeHtml(formatTime12h(doc.start_time))} - ${escapeHtml(formatTime12h(doc.end_time))}
              </div>
            </div>
            <div class="doctor-footer">
              <div class="fee">&#8377;${Number(doc.consultation_fee).toFixed(0)} <span>/ visit</span></div>
              <button type="button" class="btn btn-primary btn-sm book-doc-btn" data-id="${doc.id}">
                Book Slot
              </button>
            </div>
          </div>
        </article>
      `
      )
      .join('');

    doctorsGrid.querySelectorAll('.book-doc-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const doc = doctors.find((d) => Number(d.id) === Number(btn.dataset.id));
        if (doc) openBookingModal(doc);
      });
    });
  }

  async function loadDoctors() {
    doctorsGrid.innerHTML = '<div class="empty-state" style="grid-column: 1 / -1;">Loading specialists...</div>';
    try {
      const params = new URLSearchParams();
      if (activeSpecialty !== 'all') params.set('specialty', activeSpecialty);
      const searchVal = searchInput.value.trim();
      if (searchVal) params.set('search', searchVal);

      const res = await apiRequest(`/api/doctors?${params.toString()}`);
      if (!allSpecialtiesLoaded) {
        renderSpecialtyPills(res.data.specialties || []);
        allSpecialtiesLoaded = true;
      }
      renderDoctors(res.data.doctors || []);
    } catch (err) {
      doctorsGrid.innerHTML = `<div class="alert alert-danger">${escapeHtml(err.message)}</div>`;
    }
  }

  function shouldUseOnlinePayment() {
    return Boolean(
      selectedDoctor &&
        paymentConfig.enabled &&
        Number(selectedDoctor.consultation_fee) >= 1
    );
  }

  function getDefaultBookButtonLabel() {
    if (shouldUseOnlinePayment()) {
      return `Pay ₹${Number(selectedDoctor.consultation_fee).toFixed(0)} & Book`;
    }
    return 'Confirm Booking';
  }

  function updateConfirmButtonState() {
    const user = getUser();
    const canBookAsPatient = Boolean(user && user.role === 'patient');
    confirmBtn.disabled = !canBookAsPatient || !selectedSlot;
  }

  async function loadAvailableSlots() {
    if (!selectedDoctor) return;
    const dateStr = dateInput.value;
    selectedSlot = null;
    updateConfirmButtonState();

    if (!dateStr) return;

    slotsContainer.innerHTML = '<p class="muted">Checking slot availability...</p>';
    slotsMessage.textContent = '';

    try {
      const res = await apiRequest(`/api/doctors/${selectedDoctor.id}/slots?date=${encodeURIComponent(dateStr)}`);
      const availability = res.data;
      slotDayLabel.textContent = `(${availability.dayOfWeek})`;

      if (availability.isPastDate) {
        slotsContainer.innerHTML = '';
        slotsMessage.textContent = 'Past dates cannot be booked. Please pick today or an upcoming date.';
        return;
      }

      if (!availability.isWorkingDay) {
        slotsContainer.innerHTML = '';
        slotsMessage.textContent = `${selectedDoctor.name} does not consult on ${availability.dayOfWeek}. Available: ${selectedDoctor.available_days}.`;
        return;
      }

      const openCount = availability.slots.filter((s) => s.available).length;
      if (openCount === 0) {
        slotsMessage.textContent = 'No open slots left for this date. Please select another date.';
      } else {
        slotsMessage.textContent = `${openCount} slot(s) available.`;
      }

      slotsContainer.innerHTML = availability.slots
        .map((slot) => {
          const reasonLabel =
            slot.reason === 'booked' ? 'Booked' : slot.reason === 'past_time' ? 'Passed' : 'Open';
          return `
            <button
              type="button"
              class="slot-btn"
              data-time="${escapeHtml(slot.time)}"
              ${slot.available ? '' : 'disabled'}
              title="${slot.available ? 'Click to select' : escapeHtml(reasonLabel)}"
            >
              ${escapeHtml(formatTime12h(slot.time))}
              <span class="slot-sub">${escapeHtml(reasonLabel)}</span>
            </button>
          `;
        })
        .join('');

      slotsContainer.querySelectorAll('.slot-btn:not(:disabled)').forEach((btn) => {
        btn.addEventListener('click', () => {
          slotsContainer.querySelectorAll('.slot-btn').forEach((b) => b.classList.remove('selected'));
          btn.classList.add('selected');
          selectedSlot = btn.dataset.time;
          updateConfirmButtonState();
        });
      });
    } catch (err) {
      slotsContainer.innerHTML = '';
      slotsMessage.textContent = err.message;
    }
  }

  function openBookingModal(doctor) {
    selectedDoctor = doctor;
    selectedSlot = null;
    reasonInput.value = '';

    modalDoctorName.textContent = doctor.name;
    modalDoctorMeta.textContent = `${doctor.specialty} • ₹${Number(doctor.consultation_fee).toFixed(0)} • Available: ${doctor.available_days}`;
    confirmBtn.textContent = getDefaultBookButtonLabel();

    const today = getTodayDateString();
    dateInput.min = today;
    dateInput.value = today;

    const user = getUser();
    if (!user) {
      modalRoleNotice.innerHTML =
        'You can preview slots below. <a href="/login.html?redirect=/index.html" style="text-decoration: underline; font-weight: 700;">Sign in as a Patient</a> to confirm your booking.';
      modalRoleNotice.className = 'alert alert-info';
    } else if (user.role !== 'patient') {
      modalRoleNotice.textContent =
        'You are signed in as Clinic Admin. Switch to a Patient account to book appointments.';
      modalRoleNotice.className = 'alert alert-warning';
    } else {
      modalRoleNotice.className = 'alert hidden';
      modalRoleNotice.textContent = '';
    }

    modal.classList.add('open');
    modal.setAttribute('aria-hidden', 'false');
    loadAvailableSlots();
  }

  function closeBookingModal() {
    modal.classList.remove('open');
    modal.setAttribute('aria-hidden', 'true');
    selectedDoctor = null;
    selectedSlot = null;
  }

  document.getElementById('close-modal-btn').addEventListener('click', closeBookingModal);
  document.getElementById('cancel-modal-btn').addEventListener('click', closeBookingModal);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeBookingModal();
  });

  dateInput.addEventListener('change', loadAvailableSlots);

  bookingForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!selectedDoctor || !selectedSlot) return;

    confirmBtn.disabled = true;
    const useOnlinePayment = shouldUseOnlinePayment();
    confirmBtn.textContent = useOnlinePayment ? 'Initiating Payment...' : 'Booking...';

    try {
      const bookingPayload = {
        doctor_id: selectedDoctor.id,
        appointment_date: dateInput.value,
        time_slot: selectedSlot,
        reason: reasonInput.value.trim(),
      };

      if (useOnlinePayment) {
        if (typeof window.Cashfree !== 'function') {
          throw new Error('Cashfree payment SDK failed to load. Please refresh and try again.');
        }

        const orderRes = await apiRequest('/api/payments/create-order', {
          method: 'POST',
          body: JSON.stringify(bookingPayload),
        });

        const cashfree = window.Cashfree({ mode: orderRes.data.mode || 'sandbox' });
        const checkoutResult = await cashfree.checkout({
          paymentSessionId: orderRes.data.paymentSessionId,
          redirectTarget: '_self',
        });

        if (checkoutResult?.error) {
          throw new Error(checkoutResult.error.message || 'Payment was cancelled.');
        }
        return;
      }

      await apiRequest('/api/appointments', {
        method: 'POST',
        body: JSON.stringify(bookingPayload),
      });

      showToast('Appointment booked successfully!');
      closeBookingModal();
      setTimeout(() => {
        window.location.href = '/patient.html';
      }, 800);
    } catch (err) {
      showToast(err.message, 'error');
      await loadAvailableSlots();
    } finally {
      confirmBtn.textContent = getDefaultBookButtonLabel();
      updateConfirmButtonState();
    }
  });

  searchInput.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(loadDoctors, 250);
  });

  try {
    const cfgRes = await apiRequest('/api/payments/config');
    paymentConfig = cfgRes.data || paymentConfig;
  } catch {
    paymentConfig = { enabled: false, mode: 'sandbox' };
  }

  await loadDoctors();
});
