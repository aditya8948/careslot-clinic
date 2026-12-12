'use strict';

module.exports = (sequelize, DataTypes) => {
  const Doctor = sequelize.define(
    'Doctor',
    {
      id: {
        type: DataTypes.INTEGER,
        autoIncrement: true,
        primaryKey: true,
      },
      name: {
        type: DataTypes.STRING(100),
        allowNull: false,
      },
      specialty: {
        type: DataTypes.STRING(100),
        allowNull: false,
      },
      qualification: {
        type: DataTypes.STRING(150),
        allowNull: false,
      },
      experience_years: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 1,
      },
      consultation_fee: {
        type: DataTypes.DECIMAL(10, 2),
        allowNull: false,
        defaultValue: 500.0,
      },
      bio: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      available_days: {
        type: DataTypes.STRING(100),
        allowNull: false,
        defaultValue: 'Mon,Tue,Wed,Thu,Fri',
      },
      start_time: {
        type: DataTypes.STRING(5),
        allowNull: false,
        defaultValue: '09:00',
      },
      end_time: {
        type: DataTypes.STRING(5),
        allowNull: false,
        defaultValue: '17:00',
      },
      slot_duration_mins: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 30,
      },
      is_active: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: true,
      },
    },
    {
      tableName: 'doctors',
    }
  );

  Doctor.associate = (models) => {
    Doctor.hasMany(models.Appointment, {
      foreignKey: 'doctor_id',
      as: 'appointments',
      onDelete: 'CASCADE',
    });
    Doctor.hasMany(models.Payment, {
      foreignKey: 'doctor_id',
      as: 'payments',
      onDelete: 'CASCADE',
    });
  };

  return Doctor;
};
