'use strict';

module.exports = (sequelize, DataTypes) => {
  const User = sequelize.define(
    'User',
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
      email: {
        type: DataTypes.STRING(150),
        allowNull: false,
        unique: true,
      },
      password_hash: {
        type: DataTypes.STRING(255),
        allowNull: false,
      },
      phone: {
        type: DataTypes.STRING(20),
        allowNull: true,
      },
      role: {
        type: DataTypes.ENUM('patient', 'admin'),
        allowNull: false,
        defaultValue: 'patient',
      },
    },
    {
      tableName: 'users',
    }
  );

  User.associate = (models) => {
    User.hasMany(models.Appointment, {
      foreignKey: 'patient_id',
      as: 'appointments',
      onDelete: 'CASCADE',
    });
    User.hasMany(models.Payment, {
      foreignKey: 'patient_id',
      as: 'payments',
      onDelete: 'CASCADE',
    });
  };

  return User;
};
