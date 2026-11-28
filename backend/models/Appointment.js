
import mongoose from "mongoose";

const appointmentSchema = new mongoose.Schema(
  {
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Customer",
      required: true
    },

    service: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Service",
      required: true
    },

    startTime: {
      type: Date,
      required: true
    },

    endTime: {
      type: Date,
      required: true
    },

    // Each entry represents one reserved 30-minute interval.
    slotKeys: {
      type: [String],
      default: []
    },

    status: {
      type: String,
      enum: ["pending", "confirmed", "completed", "cancelled"],
      default: "confirmed"
    },

    notes: {
      type: String,
      default: ""
    }
  },
  {
    timestamps: true
  }
);

// Prevent two appointments from reserving the same 30-minute interval.
// Existing records without slotKeys are temporarily excluded.
appointmentSchema.index(
  { slotKeys: 1 },
  {
    unique: true,
    partialFilterExpression: {
      slotKeys: { $exists: true }
    },
    name: "unique_appointment_slot_keys"
  }
);

const Appointment = mongoose.model(
  "Appointment",
  appointmentSchema
);

export default Appointment;
