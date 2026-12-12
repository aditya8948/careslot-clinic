const bcrypt = require('bcryptjs');
const { sequelize, User, Doctor, ensureDatabaseExists } = require('./models');

async function seedDatabase() {
  await ensureDatabaseExists();
  await sequelize.sync();

  await sequelize.transaction(async (transaction) => {
    const demoUsers = [
      {
        name: 'Dr. Clinic Admin',
        email: 'admin@clinic.com',
        password: 'Admin@123',
        phone: '9876500001',
        role: 'admin',
      },
      {
        name: 'Aarav Sharma',
        email: 'patient@clinic.com',
        password: 'Patient@123',
        phone: '9876543210',
        role: 'patient',
      },
    ];

    for (const user of demoUsers) {
      const existing = await User.findOne({ where: { email: user.email }, transaction });
      if (!existing) {
        const password_hash = await bcrypt.hash(user.password, 10);
        await User.create(
          {
            name: user.name,
            email: user.email,
            password_hash,
            phone: user.phone,
            role: user.role,
          },
          { transaction }
        );
      }
    }

    const doctorCount = await Doctor.count({ transaction });
    if (doctorCount === 0) {
      await Doctor.create(
        {
          name: 'Dr. Priya Nair',
          specialty: 'Cardiology',
          qualification: 'MD, DM (Cardiology)',
          experience_years: 12,
          consultation_fee: 900,
          bio: 'Senior cardiologist specializing in preventive heart care and hypertension management.',
          available_days: 'Mon,Tue,Wed,Thu,Fri',
          start_time: '09:00',
          end_time: '16:00',
          slot_duration_mins: 30,
          is_active: true,
        },
        { transaction }
      );
    }
  });
}

if (require.main === module) {
  seedDatabase()
    .then(async () => {
      await sequelize.close();
      process.exit(0);
    })
    .catch(async (err) => {
      console.error('Seed failed:', err.message);
      await sequelize.close().catch(() => {});
      process.exit(1);
    });
}

module.exports = seedDatabase;
