'use strict';

module.exports = (sequelize, DataTypes) => {
  const Appointment = sequelize.define(
    'Appointment',
    {
      id: {
        type: DataTypes.INTEGER,
        autoIncrement: true,
        primaryKey: true,
      },
      patient_id: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
      doctor_id: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
      appointment_date: {
        type: DataTypes.DATEONLY,
        allowNull: false,
      },
      time_slot: {
        type: DataTypes.STRING(5),
        allowNull: false,
      },
      reason: {
        type: DataTypes.STRING(300),
        allowNull: false,
      },
      status: {
        type: DataTypes.ENUM('pending', 'confirmed', 'completed', 'cancelled'),
        allowNull: false,
        defaultValue: 'pending',
      },
      doctor_notes: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
    },
    {
      tableName: 'appointments',
      indexes: [
        {
          name: 'idx_appointments_doctor_date',
          fields: ['doctor_id', 'appointment_date', 'status'],
        },
        {
          name: 'idx_appointments_patient_date',
          fields: ['patient_id', 'appointment_date'],
        },
      ],
    }
  );

  Appointment.associate = (models) => {
    Appointment.belongsTo(models.User, {
      foreignKey: 'patient_id',
      as: 'patient',
      onDelete: 'CASCADE',
    });
    Appointment.belongsTo(models.Doctor, {
      foreignKey: 'doctor_id',
      as: 'doctor',
      onDelete: 'CASCADE',
    });
    Appointment.hasOne(models.Payment, {
      foreignKey: 'appointment_id',
      as: 'payment',
      onDelete: 'SET NULL',
    });
  };

  return Appointment;
};
