import mongoose from 'mongoose'

const couponSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: [true, 'Coupon code is required'],
      unique: true,
      uppercase: true,
      trim: true,
      minlength: [3, 'Coupon code must be at least 3 characters'],
      maxlength: [32, 'Coupon code cannot exceed 32 characters'],
      match: [/^[A-Z0-9_-]+$/, 'Coupon code may only contain letters, numbers, hyphens, and underscores'],
    },
    organizer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    discountType: {
      type: String,
      enum: ['percentage', 'fixed'],
      required: [true, 'Discount type is required'],
    },
    discountValue: {
      type: Number,
      required: [true, 'Discount value is required'],
      min: [1, 'Discount value must be positive'],
    },
    maxDiscount: {
      type: Number,
      default: null,
      min: [0, 'Max discount cannot be negative'],
    },
    minimumAmount: {
      type: Number,
      alias: 'minimumOrderAmount',
      default: 0,
      min: [0, 'Minimum order amount cannot be negative'],
    },
    usageLimit: {
      type: Number,
      required: [true, 'Usage limit is required'],
      min: [1, 'Usage limit must be at least 1'],
    },
    usedCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    expiryDate: {
      type: Date,
      required: [true, 'Expiry date is required'],
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    applicableEvent: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event',
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
)

couponSchema.pre('validate', function validateCouponRules() {
  if (this.discountType === 'percentage' && this.discountValue > 100) {
    this.invalidate('discountValue', 'Percentage discount cannot exceed 100%')
  }
  if (typeof this.usageLimit === 'number' && this.usedCount > this.usageLimit) {
    this.invalidate('usedCount', 'Used count cannot exceed usage limit')
  }
})

couponSchema.index({ organizer: 1, createdAt: -1 })

const Coupon = mongoose.models.Coupon || mongoose.model('Coupon', couponSchema)
export default Coupon
