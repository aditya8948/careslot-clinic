const openapiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'CareSlot Clinic API',
    version: '1.0.0',
    description:
      'REST API for the CareSlot Doctor & Clinic Appointment Booking App with JWT RBAC, MySQL row-locked slot booking, Nodemailer notifications, and Cashfree Sandbox checkout.',
  },
  servers: [
    {
      url: '/',
      description: 'Active server origin',
    },
  ],
  tags: [
    { name: 'Health', description: 'Service health check' },
    { name: 'Auth', description: 'User registration, login, and profile' },
    { name: 'Doctors', description: 'Specialist directory and live slot availability' },
    { name: 'Appointments', description: 'Booking, patient history, and clinic admin queue' },
    { name: 'Payments', description: 'Cashfree Sandbox order creation and verification' },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description: 'Paste the JWT token returned by POST /api/auth/login or /api/auth/register',
      },
    },
    schemas: {
      ErrorResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: false },
          message: { type: 'string', example: 'Validation or authorization error message' },
        },
      },
      User: {
        type: 'object',
        properties: {
          id: { type: 'integer', example: 2 },
          name: { type: 'string', example: 'Aarav Sharma' },
          email: { type: 'string', format: 'email', example: 'patient@clinic.com' },
          phone: { type: 'string', nullable: true, example: '9876543210' },
          role: { type: 'string', enum: ['patient', 'admin'], example: 'patient' },
          created_at: { type: 'string', format: 'date-time' },
        },
      },
      AuthData: {
        type: 'object',
        properties: {
          user: { $ref: '#/components/schemas/User' },
          token: { type: 'string', example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...' },
        },
      },
      Doctor: {
        type: 'object',
        properties: {
          id: { type: 'integer', example: 1 },
          name: { type: 'string', example: 'Dr. Priya Nair' },
          specialty: { type: 'string', example: 'Cardiology' },
          qualification: { type: 'string', example: 'MD, DM (Cardiology)' },
          experience_years: { type: 'integer', example: 12 },
          consultation_fee: { type: 'number', example: 900 },
          bio: { type: 'string', nullable: true },
          available_days: { type: 'string', example: 'Mon,Tue,Wed,Thu,Fri' },
          start_time: { type: 'string', example: '09:00' },
          end_time: { type: 'string', example: '16:00' },
          slot_duration_mins: { type: 'integer', example: 30 },
          is_active: { type: 'boolean', example: true },
        },
      },
      DoctorInput: {
        type: 'object',
        required: ['name', 'specialty', 'qualification'],
        properties: {
          name: { type: 'string', example: 'Dr. Meera Joshi' },
          specialty: { type: 'string', example: 'Neurology' },
          qualification: { type: 'string', example: 'MBBS, DM (Neurology)' },
          experience_years: { type: 'integer', example: 10 },
          consultation_fee: { type: 'number', example: 950 },
          bio: { type: 'string', example: 'Specialist in migraine and nerve care.' },
          available_days: {
            oneOf: [
              { type: 'string', example: 'Mon,Tue,Wed,Thu,Fri' },
              { type: 'array', items: { type: 'string' }, example: ['Mon', 'Wed', 'Fri'] },
            ],
          },
          start_time: { type: 'string', example: '09:00' },
          end_time: { type: 'string', example: '17:00' },
          slot_duration_mins: { type: 'integer', example: 30 },
          is_active: { type: 'boolean', example: true },
        },
      },
      SlotAvailability: {
        type: 'object',
        properties: {
          doctorId: { type: 'integer', example: 1 },
          date: { type: 'string', format: 'date', example: '2026-12-14' },
          dayOfWeek: { type: 'string', example: 'Mon' },
          isWorkingDay: { type: 'boolean', example: true },
          isPastDate: { type: 'boolean', example: false },
          bookedSlots: { type: 'array', items: { type: 'string' }, example: ['10:00'] },
          slots: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                time: { type: 'string', example: '09:30' },
                available: { type: 'boolean', example: true },
                reason: {
                  type: 'string',
                  nullable: true,
                  enum: ['booked', 'past_time', 'past_date', 'non_working_day', null],
                },
              },
            },
          },
        },
      },
      Appointment: {
        type: 'object',
        properties: {
          id: { type: 'integer', example: 1 },
          patient_id: { type: 'integer', example: 2 },
          doctor_id: { type: 'integer', example: 1 },
          appointment_date: { type: 'string', format: 'date', example: '2026-12-14' },
          time_slot: { type: 'string', example: '10:00' },
          reason: { type: 'string', example: 'Annual blood pressure checkup' },
          status: {
            type: 'string',
            enum: ['pending', 'confirmed', 'completed', 'cancelled'],
            example: 'pending',
          },
          doctor_notes: { type: 'string', nullable: true },
          patient_name: { type: 'string', example: 'Aarav Sharma' },
          patient_email: { type: 'string', example: 'patient@clinic.com' },
          doctor_name: { type: 'string', example: 'Dr. Priya Nair' },
          doctor_specialty: { type: 'string', example: 'Cardiology' },
          consultation_fee: { type: 'number', example: 900 },
          payment_order_id: { type: 'string', nullable: true, example: 'CS_1733920000000_a1b2c3' },
          payment_status: { type: 'string', nullable: true, example: 'PAID' },
          paid_amount: { type: 'number', nullable: true, example: 900 },
        },
      },
      AppointmentCreateInput: {
        type: 'object',
        required: ['doctor_id', 'appointment_date', 'time_slot', 'reason'],
        properties: {
          doctor_id: { type: 'integer', example: 1 },
          appointment_date: { type: 'string', format: 'date', example: '2026-12-14' },
          time_slot: { type: 'string', example: '10:30' },
          reason: { type: 'string', example: 'Routine cardiac consultation' },
        },
      },
      AdminStats: {
        type: 'object',
        properties: {
          totalAppointments: { type: 'integer', example: 12 },
          todayAppointments: { type: 'integer', example: 3 },
          pendingAppointments: { type: 'integer', example: 4 },
          confirmedAppointments: { type: 'integer', example: 5 },
          completedAppointments: { type: 'integer', example: 2 },
          activeDoctors: { type: 'integer', example: 6 },
        },
      },
      PaymentConfig: {
        type: 'object',
        properties: {
          enabled: { type: 'boolean', example: true },
          mode: { type: 'string', enum: ['sandbox', 'production'], example: 'sandbox' },
        },
      },
    },
  },
  paths: {
    '/api/health': {
      get: {
        tags: ['Health'],
        summary: 'Check API server health',
        responses: {
          200: {
            description: 'Server is up',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    success: { type: 'boolean', example: true },
                    status: { type: 'string', example: 'ok' },
                    timestamp: { type: 'string', format: 'date-time' },
                  },
                },
              },
            },
          },
        },
      },
    },
    '/api/auth/register': {
      post: {
        tags: ['Auth'],
        summary: 'Register a new patient account',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name', 'email', 'password'],
                properties: {
                  name: { type: 'string', example: 'Riya Patel' },
                  email: { type: 'string', format: 'email', example: 'riya@example.com' },
                  phone: { type: 'string', example: '9876543210' },
                  password: { type: 'string', minLength: 6, example: 'Secret@123' },
                },
              },
            },
          },
        },
        responses: {
          201: {
            description: 'Patient registered',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    success: { type: 'boolean', example: true },
                    message: { type: 'string' },
                    data: { $ref: '#/components/schemas/AuthData' },
                  },
                },
              },
            },
          },
          400: { description: 'Validation error', content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } } },
          409: { description: 'Email already exists', content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } } },
        },
      },
    },
    '/api/auth/login': {
      post: {
        tags: ['Auth'],
        summary: 'Sign in with email and password',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email', 'password'],
                properties: {
                  email: { type: 'string', format: 'email', example: 'patient@clinic.com' },
                  password: { type: 'string', example: 'Patient@123' },
                },
              },
            },
          },
        },
        responses: {
          200: {
            description: 'Login successful',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    success: { type: 'boolean', example: true },
                    message: { type: 'string' },
                    data: { $ref: '#/components/schemas/AuthData' },
                  },
                },
              },
            },
          },
          401: { description: 'Invalid credentials', content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } } },
        },
      },
    },
    '/api/auth/me': {
      get: {
        tags: ['Auth'],
        summary: 'Get authenticated user profile',
        security: [{ bearerAuth: [] }],
        responses: {
          200: {
            description: 'Current user profile',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    success: { type: 'boolean', example: true },
                    data: {
                      type: 'object',
                      properties: { user: { $ref: '#/components/schemas/User' } },
                    },
                  },
                },
              },
            },
          },
          401: { description: 'Unauthorized' },
        },
      },
    },
    '/api/doctors': {
      get: {
        tags: ['Doctors'],
        summary: 'List doctors and available specialties',
        parameters: [
          { name: 'specialty', in: 'query', schema: { type: 'string' }, description: 'Filter by exact specialty' },
          { name: 'search', in: 'query', schema: { type: 'string' }, description: 'Search name, specialty, or qualification' },
          {
            name: 'includeInactive',
            in: 'query',
            schema: { type: 'boolean' },
            description: 'Admin only: include inactive doctors when true',
          },
        ],
        responses: {
          200: {
            description: 'Doctor list and distinct specialties',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    success: { type: 'boolean', example: true },
                    data: {
                      type: 'object',
                      properties: {
                        doctors: { type: 'array', items: { $ref: '#/components/schemas/Doctor' } },
                        specialties: { type: 'array', items: { type: 'string' } },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
      post: {
        tags: ['Doctors'],
        summary: 'Add a new doctor (Admin only)',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/DoctorInput' },
            },
          },
        },
        responses: {
          201: { description: 'Doctor created' },
          400: { description: 'Validation error' },
          403: { description: 'Admin role required' },
        },
      },
    },
    '/api/doctors/{id}': {
      get: {
        tags: ['Doctors'],
        summary: 'Get a single doctor by ID',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: {
          200: { description: 'Doctor details' },
          404: { description: 'Doctor not found' },
        },
      },
      put: {
        tags: ['Doctors'],
        summary: 'Update doctor details or active status (Admin only)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/DoctorInput' },
            },
          },
        },
        responses: {
          200: { description: 'Doctor updated' },
          403: { description: 'Admin role required' },
          404: { description: 'Doctor not found' },
        },
      },
    },
    '/api/doctors/{id}/slots': {
      get: {
        tags: ['Doctors'],
        summary: 'Check real-time slot availability for a doctor on a given date',
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'integer' } },
          { name: 'date', in: 'query', required: true, schema: { type: 'string', format: 'date', example: '2026-12-14' } },
        ],
        responses: {
          200: {
            description: 'Slot availability list',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    success: { type: 'boolean', example: true },
                    data: { $ref: '#/components/schemas/SlotAvailability' },
                  },
                },
              },
            },
          },
          400: { description: 'Invalid date format or inactive doctor' },
          404: { description: 'Doctor not found' },
        },
      },
    },
    '/api/appointments': {
      post: {
        tags: ['Appointments'],
        summary: 'Book an appointment directly (Patient only)',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/AppointmentCreateInput' },
            },
          },
        },
        responses: {
          201: { description: 'Appointment booked and confirmation email dispatched' },
          400: { description: 'Validation error or non-working day/past slot' },
          403: { description: 'Patient role required' },
          409: { description: 'Slot already booked' },
        },
      },
      get: {
        tags: ['Appointments'],
        summary: 'List all appointments with filters (Admin only)',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'status', in: 'query', schema: { type: 'string', enum: ['all', 'pending', 'confirmed', 'completed', 'cancelled'] } },
          { name: 'doctorId', in: 'query', schema: { type: 'integer' } },
          { name: 'date', in: 'query', schema: { type: 'string', format: 'date' } },
          { name: 'search', in: 'query', schema: { type: 'string' } },
        ],
        responses: {
          200: { description: 'Filtered clinic appointments' },
          403: { description: 'Admin role required' },
        },
      },
    },
    '/api/appointments/my': {
      get: {
        tags: ['Appointments'],
        summary: "List the signed-in patient's appointments",
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'status', in: 'query', schema: { type: 'string', enum: ['all', 'pending', 'confirmed', 'completed', 'cancelled'] } },
        ],
        responses: {
          200: { description: 'Patient appointments' },
          403: { description: 'Patient role required' },
        },
      },
    },
    '/api/appointments/{id}/cancel': {
      patch: {
        tags: ['Appointments'],
        summary: 'Cancel own pending or confirmed appointment (Patient only)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: {
          200: { description: 'Appointment cancelled' },
          400: { description: 'Cannot cancel completed or already cancelled appointment' },
          403: { description: 'Not the owner of this appointment' },
          404: { description: 'Appointment not found' },
        },
      },
    },
    '/api/appointments/stats': {
      get: {
        tags: ['Appointments'],
        summary: 'Get summary clinic dashboard metrics (Admin only)',
        security: [{ bearerAuth: [] }],
        responses: {
          200: {
            description: 'Clinic summary metrics',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    success: { type: 'boolean', example: true },
                    data: {
                      type: 'object',
                      properties: { stats: { $ref: '#/components/schemas/AdminStats' } },
                    },
                  },
                },
              },
            },
          },
          403: { description: 'Admin role required' },
        },
      },
    },
    '/api/appointments/{id}/status': {
      patch: {
        tags: ['Appointments'],
        summary: 'Update appointment status and clinic notes (Admin only; emails patient if cancelled)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['status'],
                properties: {
                  status: { type: 'string', enum: ['confirmed', 'completed', 'cancelled'] },
                  doctor_notes: { type: 'string', example: 'Please bring your fasting blood report.' },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Status updated' },
          400: { description: 'Invalid status transition' },
          403: { description: 'Admin role required' },
          404: { description: 'Appointment not found' },
        },
      },
    },
    '/api/payments/config': {
      get: {
        tags: ['Payments'],
        summary: 'Get public Cashfree checkout configuration status',
        responses: {
          200: {
            description: 'Checkout enabled flag and environment mode',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    success: { type: 'boolean', example: true },
                    data: { $ref: '#/components/schemas/PaymentConfig' },
                  },
                },
              },
            },
          },
        },
      },
    },
    '/api/payments/create-order': {
      post: {
        tags: ['Payments'],
        summary: 'Create a Cashfree payment order for an available doctor slot (Patient only)',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/AppointmentCreateInput' },
            },
          },
        },
        responses: {
          201: { description: 'Order created with paymentSessionId for Cashfree JS SDK' },
          400: { description: 'Invalid slot or date' },
          409: { description: 'Slot already booked' },
          502: { description: 'Cashfree order creation failed' },
        },
      },
    },
    '/api/payments/verify': {
      post: {
        tags: ['Payments'],
        summary: 'Verify Cashfree order status and confirm appointment if PAID (Patient only)',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['order_id'],
                properties: {
                  order_id: { type: 'string', example: 'CS_1733920000000_a1b2c3' },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Verification result and booked appointment if paid' },
          403: { description: 'Order belongs to another patient' },
          404: { description: 'Payment order not found' },
          409: { description: 'Slot taken before payment completed' },
        },
      },
    },
  },
};

module.exports = openapiSpec;
