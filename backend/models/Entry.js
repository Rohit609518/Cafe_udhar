const mongoose = require("mongoose");

const roundCurrency = (value) =>
  Math.round((Number(value) + Number.EPSILON) * 100) / 100;

const entrySchema = new mongoose.Schema(
  {
    company: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: [true, "Company is required"],
      index: true,
    },
    date: {
      type: Date,
      required: [true, "Entry date is required"],
      default: Date.now,
    },
    teaCups: {
      type: Number,
      required: true,
      min: [0, "Tea cups cannot be negative"],
      default: 0,
      validate: {
        validator: Number.isInteger,
        message: "Tea cups must be a whole number",
      },
    },
    coffeeCups: {
      type: Number,
      required: true,
      min: [0, "Coffee cups cannot be negative"],
      default: 0,
      validate: {
        validator: Number.isInteger,
        message: "Coffee cups must be a whole number",
      },
    },
    teaPrice: {
      type: Number,
      required: [true, "Tea price per cup is required"],
      min: [0, "Tea price cannot be negative"],
    },
    coffeePrice: {
      type: Number,
      required: [true, "Coffee price per cup is required"],
      min: [0, "Coffee price cannot be negative"],
    },
    teaAmount: {
      type: Number,
      required: true,
      min: [0, "Tea amount cannot be negative"],
      default: 0,
    },
    coffeeAmount: {
      type: Number,
      required: true,
      min: [0, "Coffee amount cannot be negative"],
      default: 0,
    },
    totalAmount: {
      type: Number,
      required: true,
      min: [0, "Total amount cannot be negative"],
      default: 0,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: [300, "Notes cannot exceed 300 characters"],
      default: "",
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

entrySchema.pre("validate", function () {
  const teaCups = Number(this.teaCups) || 0;
  const coffeeCups = Number(this.coffeeCups) || 0;
  const teaPrice = Number(this.teaPrice) || 0;
  const coffeePrice = Number(this.coffeePrice) || 0;

  if (teaCups + coffeeCups <= 0) {
    this.invalidate(
      "teaCups",
      "At least one tea cup or coffee cup must be entered"
    );
  }

  this.teaAmount = roundCurrency(teaCups * teaPrice);
  this.coffeeAmount = roundCurrency(coffeeCups * coffeePrice);
  this.totalAmount = roundCurrency(this.teaAmount + this.coffeeAmount);
});

entrySchema.index({ company: 1, date: -1 });
entrySchema.index({ date: -1 });
entrySchema.index({ createdAt: -1 });

module.exports = mongoose.model("Entry", entrySchema);
