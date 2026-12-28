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
    pendingEmail: {
      type: String,
      lowercase: true,
      trim: true,
      default: undefined,
      unique: true,
      sparse: true,
    },
    emailChangeTokenHash: {
      type: String,
      select: false,
      index: true,
      sparse: true,
    },
    emailChangeTokenStage: {
      type: String,
      enum: ['current', 'new'],
    },
    emailChangeExpiresAt: {
      type: Date,
      select: false,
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
    // Defaults to false for newly registered local users; set to true after email link
    // verification or verified Google OAuth sign-in.
    isEmailVerified: {
      type: Boolean,
      default: false,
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
      maxlength: [80, 'Home city must be 80 characters or fewer.'],
    },
    phoneNumber: {
      type: String,
      default: '',
      trim: true,
      maxlength: [30, 'Phone number must be 30 characters or fewer.'],
    },
    bio: {
      type: String,
      default: '',
      trim: true,
      maxlength: [500, 'Bio must be 500 characters or fewer.'],
    },
    pronouns: {
      type: String,
      default: '',
      trim: true,
      maxlength: [50, 'Pronouns must be 50 characters or fewer.'],
    },
    dateOfBirth: {
      type: String,
      default: '',
      trim: true,
    },
    travelInterests: {
      type: [{ type: String, trim: true, maxlength: 50 }],
      default: [],
    },
    foodPreferences: {
      type: [{ type: String, trim: true, maxlength: 50 }],
      default: [],
    },
    emergencyContactName: {
      type: String,
      default: '',
      trim: true,
      maxlength: [80, 'Emergency contact name must be 80 characters or fewer.'],
    },
    emergencyContactPhone: {
      type: String,
      default: '',
      trim: true,
      maxlength: [30, 'Emergency contact phone must be 30 characters or fewer.'],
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
        delete ret.pendingEmail;
        delete ret.emailChangeTokenHash;
        delete ret.emailChangeTokenStage;
        delete ret.emailChangeExpiresAt;
        delete ret.emailVerificationTokenHash;
        delete ret.emailVerificationExpiresAt;
        delete ret.passwordResetTokenHash;
        delete ret.passwordResetExpiresAt;
        delete ret.tokenVersion;
        delete ret.phoneNumber;
        delete ret.bio;
        delete ret.pronouns;
        delete ret.dateOfBirth;
        delete ret.travelInterests;
        delete ret.foodPreferences;
        delete ret.emergencyContactName;
        delete ret.emergencyContactPhone;
        return ret;
      },
    },
  }
);

module.exports = mongoose.model('User', userSchema);
