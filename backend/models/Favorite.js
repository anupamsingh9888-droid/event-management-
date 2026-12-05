import mongoose from 'mongoose'

const favoriteSchema = new mongoose.Schema(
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
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: false,
  }
)

favoriteSchema.index({ user: 1, event: 1 }, { unique: true })
favoriteSchema.index({ user: 1, createdAt: -1 })

const Favorite = mongoose.models.Favorite || mongoose.model('Favorite', favoriteSchema)
export default Favorite
