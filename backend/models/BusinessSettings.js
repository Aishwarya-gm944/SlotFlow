
import mongoose from "mongoose";

const businessSettingsSchema = new mongoose.Schema(
  {
    businessName: {
      type: String,
      required: true,
      default: "SlotFlow Studio"
    },

    businessType: {
      type: String,
      enum: [
        "salon",
        "clinic",
        "fitness",
        "consulting",
        "education",
        "repair",
        "other"
      ],
      default: "salon"
    },

    brandColor: {
      type: String,
      default: "#7667F8"
    },

    openingTime: {
      type: String,
      required: true,
      default: "09:00"
    },

    closingTime: {
      type: String,
      required: true,
      default: "20:00"
    },

    workingDays: {
      type: [Number],
      default: [1, 2, 3, 4, 5, 6]
    },

    timezone: {
      type: String,
      default: "Asia/Kolkata"
    }
  },
  { timestamps: true }
);

const BusinessSettings = mongoose.model(
  "BusinessSettings",
  businessSettingsSchema
);

export default BusinessSettings;
