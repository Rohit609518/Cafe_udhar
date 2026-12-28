const mongoose = require("mongoose");

const companySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Company name is required"],
      trim: true,
      minlength: [2, "Company name must be at least 2 characters"],
      maxlength: [120, "Company name cannot exceed 120 characters"],
    },
    contactPerson: {
      type: String,
      trim: true,
      maxlength: [100, "Contact person name cannot exceed 100 characters"],
      default: "",
    },
    phone: {
      type: String,
      trim: true,
      maxlength: [20, "Mobile number cannot exceed 20 characters"],
      default: "",
      validate: {
        validator: (value) =>
          value === "" || /^[0-9+\-\s()]{7,20}$/.test(value),
        message: "Please enter a valid mobile number",
      },
    },
    address: {
      type: String,
      trim: true,
      maxlength: [300, "Address cannot exceed 300 characters"],
      default: "",
    },
    status: {
      type: String,
      enum: {
        values: ["active", "inactive"],
        message: "Status must be active or inactive",
      },
      default: "active",
    },
    defaultTeaPrice: {
      type: Number,
      min: [0, "Default tea price cannot be negative"],
      default: null,
    },
    defaultCoffeePrice: {
      type: Number,
      min: [0, "Default coffee price cannot be negative"],
      default: null,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: [500, "Notes cannot exceed 500 characters"],
      default: "",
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

companySchema.index({ name: 1 });
companySchema.index({ status: 1, name: 1 });
companySchema.index({ phone: 1 });

module.exports = mongoose.model("Company", companySchema);
