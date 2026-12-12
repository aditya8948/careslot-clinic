document.addEventListener('DOMContentLoaded', async () => {
  const user = await requireAuth('admin');
  if (!user) return;

  renderNavbar('admin');

  const statsEl = document.getElementById('admin-stats');
  const apptsBody = document.getElementById('admin-appointments-body');
  const doctorsBody = document.getElementById('admin-doctors-body');

  const filterStatus = document.getElementById('filter-status');
  const filterDoctor = document.getElementById('filter-doctor');
  const filterDate = document.getElementById('filter-date');
  const filterSearch = document.getElementById('filter-search');

  const panelButtons = document.querySelectorAll('.tab-btn[data-panel]');
  const panelAppointments = document.getElementById('panel-appointments');
  const panelDoctors = document.getElementById('panel-doctors');

  const statusModal = document.getElementById('status-modal');
  const statusForm = document.getElementById('status-form');
  const statusSelect = document.getElementById('status-select');
  const notesInput = document.getElementById('doctor-notes-input');
  const statusModalTitle = document.getElementById('status-modal-title');

  const doctorModal = document.getElementById('doctor-modal');
  const doctorForm = document.getElementById('doctor-form');
  const doctorModalTitle = document.getElementById('doctor-modal-title');

  let doctorsCache = [];
  let activeAppointmentId = null;
  let editingDoctorId = null;
  let searchTimer = null;

  panelButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.panel;
      panelButtons.forEach((b) => b.classList.toggle('active', b === btn));
      panelAppointments.classList.toggle('hidden', target !== 'appointments');
      panelDoctors.classList.toggle('hidden', target !== 'doctors');
    });
  });

  async function loadStats() {
    try {
      const res = await apiRequest('/api/appointments/stats');
      const s = res.data.stats;
      statsEl.innerHTML = `
        <div class="stat-card">
          <div class="stat-label">Today's Visits</div>
          <div class="stat-value">${s.todayAppointments}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Pending Approval</div>
          <div class="stat-value">${s.pendingAppointments}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Confirmed</div>
          <div class="stat-value">${s.confirmedAppointments}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Completed</div>
          <div class="stat-value">${s.completedAppointments}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Active Doctors</div>
          <div class="stat-value">${s.activeDoctors}</div>
        </div>
      `;
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function loadDoctors() {
    try {
      const res = await apiRequest('/api/doctors?includeInactive=true');
      doctorsCache = res.data.doctors || [];

      const currentSelection = filterDoctor.value;
      filterDoctor.innerHTML =
        '<option value="">All Doctors</option>' +
        doctorsCache
          .map((d) => `<option value="${d.id}">${escapeHtml(d.name)} (${escapeHtml(d.specialty)})</option>`)
          .join('');
      filterDoctor.value = currentSelection;

      if (doctorsCache.length === 0) {
        doctorsBody.innerHTML = '<tr><td colspan="6" class="muted">No doctors found.</td></tr>';
        return;
      }

      doctorsBody.innerHTML = doctorsCache
        .map(
          (doc) => `
          <tr>
            <td>
              <strong>${escapeHtml(doc.name)}</strong>
              <div class="muted">${escapeHtml(doc.qualification)} &bull; ${Number(doc.experience_years)} yrs</div>
            </td>
            <td>${escapeHtml(doc.specialty)}</td>
            <td>
              <div>${escapeHtml(doc.available_days)}</div>
              <div class="muted">${escapeHtml(formatTime12h(doc.start_time))} - ${escapeHtml(formatTime12h(doc.end_time))} (${Number(doc.slot_duration_mins)}m)</div>
            </td>
            <td>&#8377;${Number(doc.consultation_fee).toFixed(0)}</td>
            <td>
              <span class="badge ${doc.is_active ? 'badge-confirmed' : 'badge-cancelled'}">
                ${doc.is_active ? 'Active' : 'Inactive'}
              </span>
            </td>
            <td>
              <div style="display: flex; gap: 6px; flex-wrap: wrap;">
                <button type="button" class="btn btn-outline btn-sm edit-doc-btn" data-id="${doc.id}">Edit</button>
                <button type="button" class="btn ${doc.is_active ? 'btn-danger' : 'btn-success'} btn-sm toggle-doc-btn" data-id="${doc.id}">
                  ${doc.is_active ? 'Deactivate' : 'Activate'}
                </button>
              </div>
            </td>
          </tr>
        `
        )
        .join('');

      doctorsBody.querySelectorAll('.edit-doc-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const doc = doctorsCache.find((d) => Number(d.id) === Number(btn.dataset.id));
          if (doc) openDoctorModal(doc);
        });
      });

      doctorsBody.querySelectorAll('.toggle-doc-btn').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const doc = doctorsCache.find((d) => Number(d.id) === Number(btn.dataset.id));
          if (!doc) return;
          try {
            await apiRequest(`/api/doctors/${doc.id}`, {
              method: 'PUT',
              body: JSON.stringify({ is_active: !doc.is_active }),
            });
            showToast(`Doctor ${doc.is_active ? 'deactivated' : 'activated'}.`);
            await Promise.all([loadDoctors(), loadStats()]);
          } catch (err) {
            showToast(err.message, 'error');
          }
        });
      });
    } catch (err) {
      doctorsBody.innerHTML = `<tr><td colspan="6">${escapeHtml(err.message)}</td></tr>`;
    }
  }

  async function loadAppointments() {
    apptsBody.innerHTML = '<tr><td colspan="6" class="muted">Loading appointments...</td></tr>';
    try {
      const params = new URLSearchParams();
      if (filterStatus.value && filterStatus.value !== 'all') params.set('status', filterStatus.value);
      if (filterDoctor.value) params.set('doctorId', filterDoctor.value);
      if (filterDate.value) params.set('date', filterDate.value);
      if (filterSearch.value.trim()) params.set('search', filterSearch.value.trim());

      const res = await apiRequest(`/api/appointments?${params.toString()}`);
      const rows = res.data.appointments || [];

      if (rows.length === 0) {
        apptsBody.innerHTML =
          '<tr><td colspan="6" class="muted" style="text-align: center; padding: 28px;">No matching appointments found.</td></tr>';
        return;
      }

      apptsBody.innerHTML = rows
        .map((appt) => {
          const canUpdate = appt.status !== 'cancelled';
          return `
            <tr>
              <td>
                <strong>${escapeHtml(appt.patient_name)}</strong>
                <div class="muted">${escapeHtml(appt.patient_email)}</div>
                ${appt.patient_phone ? `<div class="muted">${escapeHtml(appt.patient_phone)}</div>` : ''}
              </td>
              <td>
                <strong>${escapeHtml(appt.doctor_name)}</strong>
                <div class="muted">${escapeHtml(appt.doctor_specialty)}</div>
              </td>
              <td>
                <div>${escapeHtml(formatReadableDate(appt.appointment_date))}</div>
                <div class="muted"><strong>${escapeHtml(formatTime12h(appt.time_slot))}</strong></div>
              </td>
              <td>
                <div>${escapeHtml(appt.reason)}</div>
                ${
                  appt.doctor_notes
                    ? `<div class="muted" style="margin-top: 4px;"><em>Note: ${escapeHtml(appt.doctor_notes)}</em></div>`
                    : ''
                }
              </td>
              <td>
                <span class="badge badge-${escapeHtml(appt.status)}">${escapeHtml(appt.status)}</span>
                ${
                  appt.payment_status === 'PAID'
                    ? `<div style="margin-top: 6px;">
                         <span class="badge badge-completed">Paid &#8377;${Number(appt.paid_amount || appt.consultation_fee).toFixed(0)}</span>
                       </div>
                       <div class="muted" style="margin-top: 2px; font-size: 0.76rem;">${escapeHtml(appt.payment_order_id || '')}</div>`
                    : ''
                }
              </td>
              <td>
                ${
                  canUpdate
                    ? `<button type="button" class="btn btn-outline btn-sm update-appt-btn" data-id="${appt.id}">
                         Update Status
                       </button>`
                    : '<span class="muted">Closed</span>'
                }
              </td>
            </tr>
          `;
        })
        .join('');

      apptsBody.querySelectorAll('.update-appt-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const appt = rows.find((r) => Number(r.id) === Number(btn.dataset.id));
          if (appt) openStatusModal(appt);
        });
      });
    } catch (err) {
      apptsBody.innerHTML = `<tr><td colspan="6">${escapeHtml(err.message)}</td></tr>`;
    }
  }

  function openStatusModal(appt) {
    activeAppointmentId = appt.id;
    statusModalTitle.textContent = `Update: ${appt.patient_name} (${formatTime12h(appt.time_slot)})`;

    statusSelect.innerHTML = '';
    const allowedOptions =
      appt.status === 'completed'
        ? [{ value: 'completed', label: 'Completed (Update Notes)' }]
        : [
            { value: 'confirmed', label: 'Confirmed' },
            { value: 'completed', label: 'Completed' },
            { value: 'cancelled', label: 'Cancelled' },
          ];

    allowedOptions.forEach((opt) => {
      const optionEl = document.createElement('option');
      optionEl.value = opt.value;
      optionEl.textContent = opt.label;
      statusSelect.appendChild(optionEl);
    });

    statusSelect.value = appt.status === 'pending' ? 'confirmed' : appt.status;
    notesInput.value = appt.doctor_notes || '';
    statusModal.classList.add('open');
  }

  function closeStatusModal() {
    statusModal.classList.remove('open');
    activeAppointmentId = null;
  }

  document.getElementById('close-status-modal').addEventListener('click', closeStatusModal);
  document.getElementById('cancel-status-modal').addEventListener('click', closeStatusModal);
  statusModal.addEventListener('click', (e) => {
    if (e.target === statusModal) closeStatusModal();
  });

  statusForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!activeAppointmentId) return;

    try {
      await apiRequest(`/api/appointments/${activeAppointmentId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: statusSelect.value,
          doctor_notes: notesInput.value.trim(),
        }),
      });
      showToast('Appointment updated.');
      closeStatusModal();
      await Promise.all([loadAppointments(), loadStats()]);
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  function openDoctorModal(doctor = null) {
    editingDoctorId = doctor ? doctor.id : null;
    doctorModalTitle.textContent = doctor ? `Edit ${doctor.name}` : 'Add New Doctor';

    document.getElementById('doc-name').value = doctor?.name || '';
    document.getElementById('doc-specialty').value = doctor?.specialty || '';
    document.getElementById('doc-qualification').value = doctor?.qualification || '';
    document.getElementById('doc-experience').value = doctor?.experience_years ?? 5;
    document.getElementById('doc-fee').value = doctor?.consultation_fee ?? 600;
    document.getElementById('doc-duration').value = String(doctor?.slot_duration_mins ?? 30);
    document.getElementById('doc-start').value = doctor?.start_time || '09:00';
    document.getElementById('doc-end').value = doctor?.end_time || '17:00';
    document.getElementById('doc-bio').value = doctor?.bio || '';

    const selectedDays = new Set(
      (doctor?.available_days || 'Mon,Tue,Wed,Thu,Fri').split(',').map((d) => d.trim())
    );
    document.querySelectorAll('#doc-days-group input[type="checkbox"]').forEach((cb) => {
      cb.checked = selectedDays.has(cb.value);
    });

    doctorModal.classList.add('open');
  }

  function closeDoctorModal() {
    doctorModal.classList.remove('open');
    editingDoctorId = null;
  }

  document.getElementById('open-add-doctor-btn').addEventListener('click', () => openDoctorModal(null));
  document.getElementById('close-doctor-modal').addEventListener('click', closeDoctorModal);
  document.getElementById('cancel-doctor-modal').addEventListener('click', closeDoctorModal);
  doctorModal.addEventListener('click', (e) => {
    if (e.target === doctorModal) closeDoctorModal();
  });

  doctorForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const availableDays = Array.from(
      document.querySelectorAll('#doc-days-group input[type="checkbox"]:checked')
    ).map((cb) => cb.value);

    const payload = {
      name: document.getElementById('doc-name').value.trim(),
      specialty: document.getElementById('doc-specialty').value.trim(),
      qualification: document.getElementById('doc-qualification').value.trim(),
      experience_years: Number(document.getElementById('doc-experience').value),
      consultation_fee: Number(document.getElementById('doc-fee').value),
      slot_duration_mins: Number(document.getElementById('doc-duration').value),
      start_time: document.getElementById('doc-start').value,
      end_time: document.getElementById('doc-end').value,
      available_days: availableDays,
      bio: document.getElementById('doc-bio').value.trim(),
    };

    try {
      if (editingDoctorId) {
        await apiRequest(`/api/doctors/${editingDoctorId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showToast('Doctor updated.');
      } else {
        await apiRequest('/api/doctors', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast('Doctor added.');
      }
      closeDoctorModal();
      await Promise.all([loadDoctors(), loadStats()]);
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  [filterStatus, filterDoctor, filterDate].forEach((el) => {
    el.addEventListener('change', loadAppointments);
  });

  filterSearch.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(loadAppointments, 250);
  });

  await Promise.all([loadStats(), loadDoctors(), loadAppointments()]);
});
