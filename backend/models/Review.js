import mongoose from 'mongoose'
import Event from './Event.js'

const reviewSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    event: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event',
      required: true,
      index: true,
    },
    rating: {
      type: Number,
      required: [true, 'Rating is required'],
      min: [1, 'Rating must be between 1 and 5'],
      max: [5, 'Rating must be between 1 and 5'],
    },
    comment: {
      type: String,
      required: [true, 'Review comment is required'],
      trim: true,
      minlength: [3, 'Comment must be at least 3 characters'],
      maxlength: [1500, 'Comment cannot exceed 1500 characters'],
    },
  },
  {
    timestamps: true,
  }
)

reviewSchema.index({ user: 1, event: 1 }, { unique: true })

reviewSchema.statics.recalculateEventRating = async function recalculateEventRating(eventId) {
  const objectId =
    typeof eventId === 'string' ? new mongoose.Types.ObjectId(eventId) : eventId

  const stats = await this.aggregate([
    { $match: { event: objectId } },
    {
      $group: {
        _id: '$event',
        totalReviews: { $sum: 1 },
        averageRating: { $avg: '$rating' },
      },
    },
  ])

  if (stats.length > 0) {
    await Event.findByIdAndUpdate(objectId, {
      totalReviews: stats[0].totalReviews,
      averageRating: Math.round(stats[0].averageRating * 10) / 10,
    })
  } else {
    await Event.findByIdAndUpdate(objectId, {
      totalReviews: 0,
      averageRating: 0,
    })
  }
}

const Review = mongoose.models.Review || mongoose.model('Review', reviewSchema)
export default Review
