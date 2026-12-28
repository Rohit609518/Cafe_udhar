const mongoose = require("mongoose");

const roundCurrency = (value) =>
  Math.round((Number(value) + Number.EPSILON) * 100) / 100;

const paymentSchema = new mongoose.Schema(
  {
    company: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: [true, "Company is required"],
      index: true,
    },
    amount: {
      type: Number,
      required: [true, "Payment amount is required"],
      min: [0.01, "Payment amount must be greater than zero"],
    },
    date: {
      type: Date,
      required: [true, "Payment date is required"],
      default: Date.now,
    },
    method: {
      type: String,
      enum: {
        values: ["Cash", "UPI", "Bank"],
        message: "Payment method must be Cash, UPI, or Bank",
      },
      required: [true, "Payment method is required"],
      default: "Cash",
    },
    reference: {
      type: String,
      trim: true,
      maxlength: [100, "Reference cannot exceed 100 characters"],
      default: "",
    },
    notes: {
      type: String,
      trim: true,
      maxlength: [300, "Notes cannot exceed 300 characters"],
      default: "",
    },
    overpaymentConfirmed: {
      type: Boolean,
      default: false,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Admin",
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_doc, ret) => {
        delete ret.__v;
        return ret;
      },
    },
  }
);

paymentSchema.pre("validate", function () {
  if (typeof this.amount === "number" && Number.isFinite(this.amount)) {
    this.amount = roundCurrency(this.amount);
  }
});

paymentSchema.index({ company: 1, date: -1 });
paymentSchema.index({ date: -1 });
paymentSchema.index({ method: 1, date: -1 });

module.exports = mongoose.model("Payment", paymentSchema);
