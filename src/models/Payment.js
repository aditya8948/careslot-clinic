'use strict';

module.exports = (sequelize, DataTypes) => {
  const Payment = sequelize.define(
    'Payment',
    {
      id: {
        type: DataTypes.INTEGER,
        autoIncrement: true,
        primaryKey: true,
      },
      order_id: {
        type: DataTypes.STRING(64),
        allowNull: false,
        unique: true,
      },
      payment_session_id: {
        type: DataTypes.STRING(255),
        allowNull: true,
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
      amount: {
        type: DataTypes.DECIMAL(10, 2),
        allowNull: false,
      },
      currency: {
        type: DataTypes.STRING(10),
        allowNull: false,
        defaultValue: 'INR',
      },
      status: {
        type: DataTypes.ENUM('PENDING', 'PAID', 'FAILED'),
        allowNull: false,
        defaultValue: 'PENDING',
      },
      appointment_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
        unique: true,
      },
      cf_payment_id: {
        type: DataTypes.STRING(100),
        allowNull: true,
      },
    },
    {
      tableName: 'payments',
      indexes: [
        {
          name: 'idx_payments_patient',
          fields: ['patient_id', 'status'],
        },
      ],
    }
  );

  Payment.associate = (models) => {
    Payment.belongsTo(models.User, {
      foreignKey: 'patient_id',
      as: 'patient',
      onDelete: 'CASCADE',
    });
    Payment.belongsTo(models.Doctor, {
      foreignKey: 'doctor_id',
      as: 'doctor',
      onDelete: 'CASCADE',
    });
    Payment.belongsTo(models.Appointment, {
      foreignKey: 'appointment_id',
      as: 'appointment',
      onDelete: 'SET NULL',
    });
  };

  return Payment;
};
