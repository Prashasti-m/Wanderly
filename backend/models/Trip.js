const mongoose = require('mongoose');

const tripMemberSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    role: { type: String, default: 'Member' },
    avatarColor: { type: String, default: '#087E83' },
    budget: { type: Number, default: 1200 },
    vibe: { type: String, default: 'Adventure' },
    interests: { type: [String], default: [] },
  },
  { _id: false }
);

const itineraryActivitySchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    slot: { type: String, required: true },
    title: { type: String, required: true },
    location: { type: String, default: '' },
    cost: { type: Number, default: 0 },
    duration: { type: String, default: '' },
    aiRecommended: { type: Boolean, default: false },
    image: { type: String, default: '' },
    coords: { type: [Number], default: [] },
  },
  { _id: false }
);

const itineraryDaySchema = new mongoose.Schema(
  {
    day: { type: Number, required: true },
    date: { type: String, required: true },
    title: { type: String, required: true },
    aiNote: { type: String, default: '' },
    activities: { type: [itineraryActivitySchema], default: [] },
  },
  { _id: false }
);

const votingPlaceSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    name: { type: String, required: true },
    category: { type: String, default: 'Activity' },
    description: { type: String, default: '' },
    estimatedCost: { type: Number, default: 0 },
    image: { type: String, default: '' },
    likes: { type: Number, default: 0 },
    dislikes: { type: Number, default: 0 },
    userVote: { type: String, default: null },
    coords: { type: [Number], default: [] },
  },
  { _id: false }
);

const expenseSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    title: { type: String, required: true },
    category: { type: String, default: 'Other' },
    amount: { type: Number, required: true },
    paidById: { type: String, required: true },
    splitAmongIds: { type: [String], default: [] },
    date: { type: String, default: '' },
  },
  { _id: false }
);

const packingItemSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    name: { type: String, required: true },
    category: { type: String, default: 'Travel Essentials' },
    packed: { type: Boolean, default: false },
  },
  { _id: false }
);

const tripSchema = new mongoose.Schema(
  {
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: [true, 'Trip name is required.'],
      trim: true,
      maxlength: [120, 'Trip name cannot exceed 120 characters.'],
    },
    destination: {
      type: String,
      required: [true, 'Destination is required.'],
      trim: true,
      maxlength: [120, 'Destination cannot exceed 120 characters.'],
    },
    startDate: {
      type: String,
      required: [true, 'Starting date is required.'],
      match: [/^\d{4}-\d{2}-\d{2}$/, 'Starting date must be in YYYY-MM-DD format.'],
    },
    endDate: {
      type: String,
      required: [true, 'Ending date is required.'],
      match: [/^\d{4}-\d{2}-\d{2}$/, 'Ending date must be in YYYY-MM-DD format.'],
    },
    expectedMembers: {
      type: Number,
      min: [1, 'Number of members must be at least 1.'],
      max: [30, 'Number of members cannot exceed 30.'],
      default: 1,
    },
    invitedEmails: {
      type: [String],
      default: [],
    },
    status: {
      type: String,
      enum: ['Draft', 'Planning', 'Confirmed', 'Completed'],
      default: 'Planning',
    },
    draftExpiresAt: { type: Date, default: null },
    budgetPerPerson: {
      type: Number,
      min: [50, 'Budget per person must be at least $50.'],
      max: [1000000, 'Budget per person cannot exceed $1,000,000.'],
      default: 1500,
    },
    vibe: {
      type: String,
      default: 'Food and Culture',
      trim: true,
    },
    interests: {
      type: [String],
      default: [],
    },
    coverImage: {
      type: String,
      default: '',
    },
    weatherSummary: {
      type: String,
      default: '',
    },
    centerCoords: {
      type: [Number],
      default: [48.8566, 2.3522],
    },
    members: {
      type: [tripMemberSchema],
      default: [],
    },
    itinerary: {
      type: [itineraryDaySchema],
      default: [],
    },
    votingPlaces: {
      type: [votingPlaceSchema],
      default: [],
    },
    expenses: {
      type: [expenseSchema],
      default: [],
    },
    packingList: {
      type: [packingItemSchema],
      default: [],
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        ret.id = ret._id.toString();
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

tripSchema.index({ draftExpiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model('Trip', tripSchema);
