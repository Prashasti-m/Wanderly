const mongoose = require('mongoose');
const { isValidEmailFormat } = require('../utils/authValidation');

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Full name is required.'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters.'],
    },
    email: {
      type: String,
      required: [true, 'Email address is required.'],
      unique: true,
      lowercase: true,
      trim: true,
      validate: {
        validator: isValidEmailFormat,
        message: 'Enter a valid email address.',
      },
    },
    passwordHash: {
      type: String,
      required: function () {
        return this.authProvider !== 'google';
      },
      select: false,
    },
    authProvider: {
      type: String,
      enum: ['local', 'google'],
      default: 'local',
    },
    googleId: {
      type: String,
      sparse: true,
      index: true,
    },
    // Defaults to true so pre-existing accounts in MongoDB continue working without lockouts.
    // New local registrations explicitly set isEmailVerified = false until verified via email link.
    isEmailVerified: {
      type: Boolean,
      default: true,
    },
    emailVerificationTokenHash: {
      type: String,
      select: false,
      index: true,
      sparse: true,
    },
    emailVerificationExpiresAt: {
      type: Date,
      select: false,
    },
    passwordResetTokenHash: {
      type: String,
      select: false,
      index: true,
      sparse: true,
    },
    passwordResetExpiresAt: {
      type: Date,
      select: false,
    },
    passwordChangedAt: {
      type: Date,
    },
    tokenVersion: {
      type: Number,
      default: 0,
    },
    avatarColor: {
      type: String,
      default: '#087E83',
      trim: true,
    },
    homeCity: {
      type: String,
      default: '',
      trim: true,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        ret.id = ret._id.toString();
        delete ret._id;
        delete ret.__v;
        delete ret.passwordHash;
        delete ret.emailVerificationTokenHash;
        delete ret.emailVerificationExpiresAt;
        delete ret.passwordResetTokenHash;
        delete ret.passwordResetExpiresAt;
        delete ret.tokenVersion;
        return ret;
      },
    },
  }
);

module.exports = mongoose.model('User', userSchema);
