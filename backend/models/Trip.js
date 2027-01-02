const mongoose = require('mongoose');

function isCoordinatePairOrEmpty(value) {
  if (!Array.isArray(value) || value.length === 0) return Array.isArray(value);
  return value.length === 2 && value.every(Number.isFinite) &&
    value[0] >= -90 && value[0] <= 90 && value[1] >= -180 && value[1] <= 180;
}

const tripMemberSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    role: { type: String, default: 'Member' },
    avatarColor: { type: String, default: '#087E83' },
    // Each member owns this preference set; an unset submission stays pending.
    budget: { type: Number, min: 1 },
    vibe: { type: String, default: '' },
    interests: { type: [String], default: [] },
    foodPreferences: { type: [String], default: [] },
    accommodationPreferences: { type: [String], default: [] },
    activityPreferences: { type: [String], default: [] },
    preferencesSubmitted: { type: Boolean, default: false },
    preferencesSubmittedAt: { type: Date, default: null },
  },
  { _id: false }
);

const tripNotificationSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    recipientUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    type: { type: String, enum: ['itinerary_review', 'trip_updated'], default: 'itinerary_review' },
    title: { type: String, required: true },
    message: { type: String, required: true },
    version: { type: Number, default: 0 },
    dedupeKey: { type: String, required: true },
    readAt: { type: Date, default: null },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const itineraryActivitySchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    slot: { type: String, required: true },
    title: { type: String, required: true },
    location: { type: String, default: '' },
    address: { type: String, default: '' },
    description: { type: String, default: '' },
    startTime: { type: String, default: '' },
    endTime: { type: String, default: '' },
    openingHours: { type: String, default: '' },
    operatingDays: { type: String, default: '' },
    cost: { type: Number, default: 0 },
    priceStatus: { type: String, enum: ['verified', 'estimated', 'unavailable'], default: 'estimated' },
    priceNote: { type: String, default: '' },
    duration: { type: String, default: '' },
    visitDurationMinutes: { type: Number, default: 0 },
    travelTimeMinutes: { type: Number, default: 0 },
    travelDistanceKm: { type: Number, default: 0, min: 0 },
    travelEstimateSource: { type: String, enum: ['', 'google_routes', 'geographic', 'osrm'], default: '' },
    travelFrom: { type: String, default: '' },
    aiRecommended: { type: Boolean, default: false },
    image: { type: String, default: '' },
    imageAttribution: { type: String, default: '' },
    imageLicense: { type: String, default: '' },
    imageSourceUrl: { type: String, default: '' },
    coords: { type: [Number], default: [], validate: { validator: isCoordinatePairOrEmpty, message: 'Coordinates must be an empty list or a valid latitude/longitude pair.' } },
    sourceId: { type: String, default: '' },
    sourceUrl: { type: String, default: '' },
    googlePlaceId: { type: String, default: '' },
    googleMapsUri: { type: String, default: '' },
    category: { type: String, default: '' },
    rating: { type: Number, default: null },
    userRatingCount: { type: Number, default: 0 },
    priceLevel: { type: String, default: '' },
    priceLevelLabel: { type: String, default: '' },
  },
  { _id: false }
);

const foodRecommendationSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    location: { type: String, default: '' },
    address: { type: String, default: '' },
    cuisine: { type: String, default: '' },
    openingHours: { type: String, default: '' },
    mealType: { type: String, default: '' },
    recommendation: { type: String, default: '' },
    rating: { type: Number, default: null },
    userRatingCount: { type: Number, default: 0 },
    priceLevel: { type: String, default: '' },
    priceLevelLabel: { type: String, default: '' },
    googlePlaceId: { type: String, default: '' },
    googleMapsUri: { type: String, default: '' },
    sourceId: { type: String, default: '' },
    sourceUrl: { type: String, default: '' },
    coords: { type: [Number], default: [], validate: { validator: isCoordinatePairOrEmpty, message: 'Coordinates must be an empty list or a valid latitude/longitude pair.' } },
  },
  { _id: false }
);

const mealBreakSchema = new mongoose.Schema(
  {
    meal: { type: String, default: '' },
    timeWindow: { type: String, default: '' },
    note: { type: String, default: '' },
  },
  { _id: false }
);

const itineraryBudgetSchema = new mongoose.Schema(
  {
    accommodation: { type: Number, default: 0, min: 0 },
    food: { type: Number, default: 0, min: 0 },
    transport: { type: Number, default: 0, min: 0 },
    activities: { type: Number, default: 0, min: 0 },
    miscellaneous: { type: Number, default: 0, min: 0 },
    total: { type: Number, default: 0, min: 0 },
  },
  { _id: false }
);

const transportationLegSchema = new mongoose.Schema(
  {
    mode: { type: String, default: '' },
    operator: { type: String, default: '' },
    departurePoint: { type: String, default: '' },
    arrivalPoint: { type: String, default: '' },
    durationMinutes: { type: Number, default: null, min: 0 },
    distanceKm: { type: Number, default: null, min: 0 },
    fareAmount: { type: Number, default: null, min: 0 },
    fareCurrency: { type: String, default: '' },
    groupFareAmount: { type: Number, default: null, min: 0 },
    fareRangeMinINR: { type: Number, default: null, min: 0 },
    fareRangeMaxINR: { type: Number, default: null, min: 0 },
    farePerPersonINR: { type: Number, default: null, min: 0 },
    fareStatus: { type: String, enum: ['live_quote', 'provider', 'estimated', 'unavailable'], default: 'unavailable' },
    fareSource: { type: String, default: '' },
    source: { type: String, default: '' },
    sourceUrl: { type: String, default: '' },
    departureAt: { type: String, default: '' },
    arrivalAt: { type: String, default: '' },
  },
  { _id: false }
);

const vehicleCostDetailsSchema = new mongoose.Schema(
  {
    fuelType: { type: String, default: 'petrol' },
    fuelLabel: { type: String, default: 'Petrol' },
    fuelUnit: { type: String, default: 'L' },
    mileage: { type: Number, default: 16, min: 1 },
    fuelPriceINR: { type: Number, default: 105, min: 0 },
    fuelRequired: { type: Number, default: 0, min: 0 },
    fuelCostINR: { type: Number, default: 0, min: 0 },
    tollChargesINR: { type: Number, default: null, min: 0 },
    tollStatus: { type: String, enum: ['provider', 'user_entered', 'unavailable'], default: 'unavailable' },
    tollSourceLabel: { type: String, default: 'Toll charges not available' },
    otherCostsINR: { type: Number, default: 0, min: 0 },
    totalVehicleCostINR: { type: Number, default: 0, min: 0 },
    passengers: { type: Number, default: 1, min: 1 },
    perPersonCostINR: { type: Number, default: 0, min: 0 },
    isEstimate: { type: Boolean, default: true },
    assumptionsNote: { type: String, default: '' },
  },
  { _id: false }
);

const vehicleConfigSchema = new mongoose.Schema(
  {
    fuelType: { type: String, enum: ['petrol', 'diesel', 'cng', 'ev'], default: 'petrol' },
    mileage: { type: Number, default: 16, min: 1 },
    fuelPriceINR: { type: Number, default: 105, min: 0 },
    tollChargesINR: { type: Number, default: null, min: 0 },
    otherCostsINR: { type: Number, default: 0, min: 0 },
    passengers: { type: Number, default: null, min: 1 },
  },
  { _id: false }
);

const selectedJourneySnapshotSchema = new mongoose.Schema(
  {
    optionId: { type: String, default: '' },
    mode: { type: String, default: '' },
    modeLabel: { type: String, default: '' },
    provider: { type: String, default: '' },
    operator: { type: String, default: '' },
    origin: { type: String, default: '' },
    destination: { type: String, default: '' },
    route: { type: String, default: '' },
    departureAt: { type: String, default: '' },
    arrivalAt: { type: String, default: '' },
    durationMinutes: { type: Number, default: null, min: 0 },
    farePerPersonINR: { type: Number, default: null, min: 0 },
    totalCostINR: { type: Number, default: null, min: 0 },
    fareType: { type: String, enum: ['actual', 'estimated', 'unavailable'], default: 'unavailable' },
    selectedAt: { type: Date, default: null },
  },
  { _id: false }
);

const transportationOptionSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    mode: { type: String, required: true },
    modeLabel: { type: String, default: '' },
    operator: { type: String, default: '' },
    trainNumber: { type: String, default: '' },
    trainName: { type: String, default: '' },
    departureStation: { type: String, default: '' },
    arrivalStation: { type: String, default: '' },
    departurePoint: { type: String, default: '' },
    arrivalPoint: { type: String, default: '' },
    departureAt: { type: String, default: '' },
    arrivalAt: { type: String, default: '' },
    durationMinutes: { type: Number, default: null, min: 0 },
    distanceKm: { type: Number, default: null, min: 0 },
    transferCount: { type: Number, default: 0, min: 0 },
    transferLocations: { type: [String], default: [] },
    intermediateStopsCount: { type: Number, default: null, min: 0 },
    waitMinutes: { type: Number, default: null, min: 0 },
    serviceCategory: { type: String, default: '' },
    highways: { type: [String], default: [] },
    routeGeometry: { type: [[Number]], default: [] },
    ticketFarePerPersonINR: { type: Number, default: null, min: 0 },
    transferCostPerPersonINR: { type: Number, default: 0, min: 0 },
    transferVehicleCostINR: { type: Number, default: 0, min: 0 },
    transferDistanceKm: { type: Number, default: 0, min: 0 },
    fareClasses: { type: [mongoose.Schema.Types.Mixed], default: [] },
    fareAmount: { type: Number, default: null, min: 0 },
    fareCurrency: { type: String, default: '' },
    groupFareAmount: { type: Number, default: null, min: 0 },
    fareRangeMinINR: { type: Number, default: null, min: 0 },
    fareRangeMaxINR: { type: Number, default: null, min: 0 },
    farePerPersonINR: { type: Number, default: null, min: 0 },
    groupFareINR: { type: Number, default: null, min: 0 },
    groupFareRangeMinINR: { type: Number, default: null, min: 0 },
    groupFareRangeMaxINR: { type: Number, default: null, min: 0 },
    flightFarePerPersonINR: { type: Number, default: null, min: 0 },
    fareType: { type: String, enum: ['actual', 'estimated', 'unavailable'], default: 'unavailable' },
    fareStatus: { type: String, enum: ['live_quote', 'provider', 'estimated', 'partial', 'unavailable'], default: 'unavailable' },
    fareSource: { type: String, default: '' },
    fareIncludesTransfers: { type: Boolean, default: false },
    budgetImpactIncluded: { type: Boolean, default: false },
    vehicleCostDetails: { type: vehicleCostDetailsSchema, default: undefined },
    source: { type: String, default: '' },
    dataFreshness: { type: String, default: '' },
    lastUpdatedAt: { type: String, default: '' },
    sourceUrl: { type: String, default: '' },
    bookingUrl: { type: String, default: '' },
    legs: { type: [transportationLegSchema], default: [] },
  },
  { _id: false }
);

const transportationBudgetSummarySchema = new mongoose.Schema(
  {
    budgetCapPerPersonINR: { type: Number, default: 0, min: 0 },
    baseTripEstimatePerPersonINR: { type: Number, default: 0, min: 0 },
    outboundJourneyPerPersonINR: { type: Number, default: null, min: 0 },
    localTransportPerPersonINR: { type: Number, default: 0, min: 0 },
    returnJourneyPerPersonINR: { type: Number, default: null, min: 0 },
    estimatedTransportPerPersonINR: { type: Number, default: 0, min: 0 },
    groupTransportTotalINR: { type: Number, default: 0, min: 0 },
    estimatedTripTotalPerPersonINR: { type: Number, default: 0, min: 0 },
    remainingBudgetPerPersonINR: { type: Number, default: 0 },
    overBudget: { type: Boolean, default: false },
    legacyTransportUnpacked: { type: Boolean, default: false },
    incompleteFareDirections: { type: [String], default: [] },
  },
  { _id: false }
);

const transportationPlanSchema = new mongoose.Schema(
  {
    status: { type: String, enum: ['ready', 'partial', 'unavailable'], default: 'unavailable' },
    origin: { type: String, default: '' },
    destination: { type: String, default: '' },
    firstLocation: { type: String, default: '' },
    lastLocation: { type: String, default: '' },
    firstPlaceId: { type: String, default: '' },
    lastPlaceId: { type: String, default: '' },
    itineraryVersion: { type: Number, default: 0 },
    startDate: { type: String, default: '' },
    endDate: { type: String, default: '' },
    travelerCount: { type: Number, default: 1, min: 1 },
    perPersonBudgetINR: { type: Number, default: 0, min: 0 },
    usingPrivateVehicle: { type: Boolean, default: null },
    vehicleConfig: { type: vehicleConfigSchema, default: () => ({}) },
    outboundOptions: { type: [transportationOptionSchema], default: [] },
    returnOptions: { type: [transportationOptionSchema], default: [] },
    selectedOutboundOptionId: { type: String, default: '' },
    selectedReturnOptionId: { type: String, default: '' },
    selectedOutbound: { type: selectedJourneySnapshotSchema, default: () => ({}) },
    selectedReturn: { type: selectedJourneySnapshotSchema, default: () => ({}) },
    nearbyStations: { type: mongoose.Schema.Types.Mixed, default: () => ({}) },
    searchedRailCombinations: { type: [String], default: [] },
    notes: { type: [String], default: [] },
    budgetSummary: { type: transportationBudgetSummarySchema, default: () => ({}) },
    generatedAt: { type: Date, default: Date.now },
    lastUpdatedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const itineraryDaySchema = new mongoose.Schema(
  {
    day: { type: Number, required: true },
    date: { type: String, required: true },
    title: { type: String, required: true },
    aiNote: { type: String, default: '' },
    paceNote: { type: String, default: '' },
    activities: { type: [itineraryActivitySchema], default: [] },
    foodRecommendations: { type: [foodRecommendationSchema], default: [] },
    mealBreaks: { type: [mealBreakSchema], default: [] },
    budgetBreakdown: { type: itineraryBudgetSchema, default: () => ({}) },
  },
  { _id: false }
);

const itineraryVersionSchema = new mongoose.Schema(
  {
    version: { type: Number, required: true },
    status: { type: String, enum: ['Preliminary', 'Group Personalized', 'Finalized'], required: true },
    generatedAt: { type: Date, default: Date.now },
    savedAt: { type: Date, default: Date.now },
    reason: { type: String, default: '' },
    preferenceMemberIds: { type: [String], default: [] },
    preferenceMemberNames: { type: [String], default: [] },
    preferenceMemberCount: { type: Number, default: 0 },
    groupSize: { type: Number, default: 1 },
    perPersonBudget: { type: Number, default: 0 },
    totalBudget: { type: Number, default: 0 },
    budgetBreakdown: { type: itineraryBudgetSchema, default: () => ({}) },
    sourceAttribution: { type: String, default: 'Google Maps Platform' },
    days: { type: [itineraryDaySchema], default: [] },
  },
  { _id: false }
);

const tripVoteSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    vote: { type: String, enum: ['like', 'dislike'], required: true },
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
    coords: { type: [Number], default: [], validate: { validator: isCoordinatePairOrEmpty, message: 'Coordinates must be an empty list or a valid latitude/longitude pair.' } },
    votes: { type: [tripVoteSchema], default: [] },
  },
  { _id: false }
);

const expenseSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    title: { type: String, required: true, trim: true, maxlength: 140 },
    category: { type: String, default: 'Other' },
    amount: { type: Number, required: true, min: 0.01 },
    paidById: { type: String, required: true },
    splitAmongIds: { type: [String], default: [] },
    date: { type: String, default: '' },
    addedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    updatedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const packingItemSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    name: { type: String, required: true, trim: true, maxlength: 140 },
    category: { type: String, default: 'Travel Essentials' },
    packed: { type: Boolean, default: false },
    source: {
      type: String,
      enum: ['weather', 'climate', 'activity', 'ai', 'user', 'default'],
      default: 'user',
    },
    reason: { type: String, default: '', maxlength: 200 },
    addedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    updatedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const weatherMetaSchema = new mongoose.Schema(
  {
    source: {
      type: String,
      enum: ['live_forecast', 'historical_seasonal_average', 'mixed_forecast_and_seasonal', 'unavailable'],
      default: 'unavailable',
    },
    label: { type: String, default: 'Weather unavailable' },
    tempMinC: { type: Number, default: null },
    tempMaxC: { type: Number, default: null },
    precipitationMm: { type: Number, default: null },
    rainProbabilityMax: { type: Number, default: null },
    uvIndexMax: { type: Number, default: null },
    windSpeedMaxKmh: { type: Number, default: null },
    forecastDays: { type: Number, default: 0 },
    historicalDays: { type: Number, default: 0 },
    historicalYearsSampled: { type: Number, default: 0 },
    fetchedAt: { type: Date, default: null },
    attribution: { type: String, default: 'Open-Meteo' },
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
    description: {
      type: String,
      trim: true,
      maxlength: [1000, 'Trip description cannot exceed 1000 characters.'],
      default: '',
    },
    detailsUpdatedAt: { type: Date, default: null },
    destination: {
      type: String,
      required: [true, 'Destination is required.'],
      trim: true,
      maxlength: [120, 'Destination cannot exceed 120 characters.'],
    },
    startingLocation: {
      type: String,
      trim: true,
      maxlength: [120, 'Starting location cannot exceed 120 characters.'],
      default: '',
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
    archivedManually: { type: Boolean, default: false },
    completedAt: { type: Date, default: null },
    duplicatedFrom: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Trip',
      default: null,
    },
    draftExpiresAt: { type: Date, default: null },
    // Stable id sent by the client for one-shot creation; prevents duplicate inserts on retry/refresh.
    clientRequestId: { type: String, default: undefined },
    invitationsDispatchedAt: { type: Date, default: null },
    // Background AI itinerary generation state; the frontend polls this after refresh.
    generation: {
      status: { type: String, enum: ['idle', 'pending', 'running', 'succeeded', 'failed'], default: 'idle' },
      mode: { type: String, default: 'preliminary' },
      attempts: { type: Number, default: 0 },
      startedAt: { type: Date, default: null },
      finishedAt: { type: Date, default: null },
      error: { type: String, default: '' },
      errorCode: { type: String, default: '' },
      budgetRecommendation: { type: mongoose.Schema.Types.Mixed, default: null },
    },
    // Legacy group-level values remain readable for trips created before member preferences.
    budgetPerPerson: {
      type: Number,
      min: [1, 'Budget per person must be greater than zero.'],
      max: [1000000, 'Budget per person cannot exceed ₹10,00,000.'],
    },
    vibe: {
      type: String,
      trim: true,
    },
    interests: {
      type: [String],
    },
    coverImage: {
      type: String,
      default: '',
    },
    weatherSummary: {
      type: String,
      default: '',
    },
    weatherMeta: {
      type: weatherMetaSchema,
      default: () => ({}),
    },
    centerCoords: {
      type: [Number],
      default: [],
      validate: { validator: isCoordinatePairOrEmpty, message: 'Destination coordinates must be empty or a valid latitude/longitude pair.' },
    },
    centerDestination: { type: String, default: '' },
    members: {
      type: [tripMemberSchema],
      default: [],
    },
    itinerary: {
      type: [itineraryDaySchema],
      default: [],
    },
    transportationPlan: { type: transportationPlanSchema, default: () => ({}) },
    itineraryMeta: {
      status: { type: String, enum: ['Preliminary', 'Group Personalized', 'Finalized'], default: 'Preliminary' },
      generatedAt: { type: Date, default: null },
      preferenceMemberIds: { type: [String], default: [] },
      preferenceMemberNames: { type: [String], default: [] },
      preferenceMemberCount: { type: Number, default: 0 },
      groupSize: { type: Number, default: 1 },
      perPersonBudget: { type: Number, default: 0 },
      totalBudget: { type: Number, default: 0 },
      budgetBreakdown: { type: itineraryBudgetSchema, default: () => ({}) },
      transportCostBasis: { type: String, enum: ['', 'local_only'], default: '' },
      priceBasis: { type: String, default: 'Estimated only; prices are not live.' },
      sourceAttribution: { type: String, default: 'Google Maps Platform' },
      limitedAttractionsNotice: { type: String, default: '' },
      weatherNote: { type: String, default: '' },
      version: { type: Number, default: 0 },
      modifiedAt: { type: Date, default: null },
      needsRegeneration: { type: Boolean, default: false },
      staleReason: { type: String, default: '' },
      voteCount: { type: Number, default: 0 },
      approvedBy: { type: [String], default: [] },
    },
    itineraryVersions: { type: [itineraryVersionSchema], default: [] },
    notifications: { type: [tripNotificationSchema], default: [] },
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
tripSchema.index(
  { createdBy: 1, clientRequestId: 1 },
  { unique: true, partialFilterExpression: { clientRequestId: { $type: 'string' } } }
);

module.exports = mongoose.model('Trip', tripSchema);