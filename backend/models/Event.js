import mongoose from 'mongoose'

export const EVENT_CATEGORIES = [
  'Concerts',
  'Technology',
  'Sports',
  'Food',
  'Workshops',
  'Festivals',
]

const eventSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Event title is required'],
      trim: true,
      minlength: [3, 'Title must be at least 3 characters'],
      maxlength: [160, 'Title cannot exceed 160 characters'],
    },
    description: {
      type: String,
      required: [true, 'Event description is required'],
      trim: true,
      minlength: [10, 'Description must be at least 10 characters'],
      maxlength: [4000, 'Description cannot exceed 4000 characters'],
    },
    category: {
      type: String,
      required: [true, 'Event category is required'],
      enum: {
        values: EVENT_CATEGORIES,
        message: 'Invalid event category',
      },
      index: true,
    },
    coverImage: {
      type: String,
      default: '/sunset.png',
      trim: true,
    },
    organizer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Event organizer is required'],
      index: true,
    },
    venue: {
      type: String,
      required: [true, 'Venue is required'],
      trim: true,
      maxlength: [200, 'Venue cannot exceed 200 characters'],
    },
    city: {
      type: String,
      required: [true, 'City is required'],
      trim: true,
      maxlength: [100, 'City cannot exceed 100 characters'],
      index: true,
    },
    address: {
      type: String,
      default: '',
      trim: true,
      maxlength: [300, 'Address cannot exceed 300 characters'],
    },
    eventDate: {
      type: Date,
      required: [true, 'Event date is required'],
      index: true,
    },
    startTime: {
      type: String,
      alias: 'eventTime',
      required: [true, 'Event time is required'],
      default: '18:00',
      trim: true,
    },
    endTime: {
      type: String,
      default: '21:00',
      trim: true,
    },
    ticketPrice: {
      type: Number,
      required: [true, 'Ticket price is required'],
      min: [0, 'Ticket price cannot be negative'],
    },
    totalSeats: {
      type: Number,
      required: [true, 'Total seats is required'],
      min: [1, 'Total seats must be at least 1'],
      max: [100000, 'Total seats cannot exceed 100,000'],
    },
    availableSeats: {
      type: Number,
      required: [true, 'Available seats is required'],
      min: [0, 'Available seats cannot be negative'],
    },
    tags: {
      type: [String],
      default: [],
    },
    status: {
      type: String,
      enum: ['draft', 'published', 'cancelled', 'completed'],
      default: 'published',
      index: true,
    },
    averageRating: {
      type: Number,
      default: 0,
      min: 0,
      max: 5,
    },
    totalReviews: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
)

eventSchema.pre('validate', function checkSeatBounds() {
  if (this.availableSeats === undefined || this.availableSeats === null) {
    this.availableSeats = this.totalSeats
  }
  if (typeof this.totalSeats === 'number' && this.availableSeats > this.totalSeats) {
    this.invalidate('availableSeats', 'Available seats cannot exceed total seats')
  }
})

eventSchema.index({ status: 1, eventDate: 1 })
eventSchema.index({ status: 1, category: 1, city: 1 })
eventSchema.index({ organizer: 1, createdAt: -1 })
eventSchema.index({ title: 'text', description: 'text', venue: 'text', city: 'text', tags: 'text' })

const Event = mongoose.models.Event || mongoose.model('Event', eventSchema)
export default Event
