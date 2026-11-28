
import express from "express";
import mongoose from "mongoose";
import Appointment from "../models/Appointment.js";
import Customer from "../models/Customer.js";
import Service from "../models/Service.js";
import BusinessSettings from "../models/BusinessSettings.js";

const router = express.Router();
// Generate one unique key for every 30-minute interval.
const generateSlotKeys = (start, end) => {
  const slotKeys = [];
  const interval = 30 * 60 * 1000;

  for (
    let time = start.getTime();
    time < end.getTime();
    time += interval
  ) {
    slotKeys.push(`slot_${Math.floor(time / interval)}`);
  }

  return slotKeys;
};


// 1. Create an appointment
router.post("/", async (req, res) => {
  try {
    const { customerId, serviceId, startTime, notes } = req.body;

    // Validate required fields
    if (!customerId || !serviceId || !startTime) {
      return res.status(400).json({
        success: false,
        message: "Customer, service and start time are required"
      });
    }

    // Validate MongoDB IDs
    if (
      !mongoose.isValidObjectId(customerId) ||
      !mongoose.isValidObjectId(serviceId)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid customer ID or service ID"
      });
    }

    // Check customer
    const customer = await Customer.findById(customerId);

    if (!customer) {
      return res.status(404).json({
        success: false,
        message: "Customer not found"
      });
    }

    // Check active service
    const service = await Service.findOne({
      _id: serviceId,
      isActive: true
    });

    if (!service) {
      return res.status(404).json({
        success: false,
        message: "Active service not found"
      });
    }

    // Validate appointment date
    const start = new Date(startTime);

    if (
      typeof startTime !== "string" ||
      Number.isNaN(start.getTime()) ||
      start <= new Date()
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid future appointment time"
      });
    }

    // Get business settings
    const settings = await BusinessSettings.findOne();

    if (!settings) {
      return res.status(404).json({
        success: false,
        message: "Business settings not found"
      });
    }

    // Validate business hours format
    const timePattern = /^([01]\d|2[0-3]):([0-5]\d)$/;

    if (
      !timePattern.test(settings.openingTime) ||
      !timePattern.test(settings.closingTime)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid business hours configuration"
      });
    }

    const [openingHour, openingMinute] =
      settings.openingTime.split(":").map(Number);

    const [closingHour, closingMinute] =
      settings.closingTime.split(":").map(Number);

    const openingMinutes = openingHour * 60 + openingMinute;
    const closingMinutes = closingHour * 60 + closingMinute;

    if (closingMinutes <= openingMinutes) {
      return res.status(400).json({
        success: false,
        message: "Business closing time must be after opening time"
      });
    }

    // Convert appointment time into business-local date and time
    const formatter = new Intl.DateTimeFormat("en-GB", {
      timeZone: settings.timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23"
    });

    const getLocalParts = (date) => {
      const parts = formatter.formatToParts(date);

      return Object.fromEntries(
        parts
          .filter((part) => part.type !== "literal")
          .map((part) => [part.type, part.value])
      );
    };

    const localStart = getLocalParts(start);

    const localDate = `${localStart.year}-${localStart.month}-${localStart.day}`;

    const localStartMinutes =
      Number(localStart.hour) * 60 +
      Number(localStart.minute);

    // Check valid working day
    const [year, month, day] = localDate.split("-").map(Number);

    const weekday = new Date(
      Date.UTC(year, month - 1, day)
    ).getUTCDay();

    if (!settings.workingDays.includes(weekday)) {
      return res.status(400).json({
        success: false,
        message: "Salon is closed on this day"
      });
    }

    // Calculate appointment end time
    const end = new Date(
      start.getTime() + service.durationMinutes * 60 * 1000
    );

    const localEnd = getLocalParts(end);

    const endDate =
      `${localEnd.year}-${localEnd.month}-${localEnd.day}`;

    const localEndMinutes =
      Number(localEnd.hour) * 60 +
      Number(localEnd.minute);

    // Check appointment starts within business hours
    if (localStartMinutes < openingMinutes) {
      return res.status(400).json({
        success: false,
        message: "Appointment starts before business opening time"
      });
    }

    if (localStartMinutes >= closingMinutes) {
      return res.status(400).json({
        success: false,
        message: "Appointment starts after business closing time"
      });
    }

    // Appointment must finish before closing
    if (
      endDate !== localDate ||
      localEndMinutes > closingMinutes
    ) {
      return res.status(400).json({
        success: false,
        message: "Appointment must finish before salon closing time"
      });
    }

    // Prevent appointments with seconds or milliseconds
    if (
  Number(localStart.second) !== 0 ||
  start.getUTCMilliseconds() !== 0 ||
  localStartMinutes % 30 !== 0
) {
  return res.status(400).json({
    success: false,
    message: "Appointment start time must be on a 30-minute interval"
  });
}

    // Check overlapping appointments
    const conflictingAppointment = await Appointment.findOne({
      status: { $ne: "cancelled" },
      startTime: { $lt: end },
      endTime: { $gt: start }
    });

    if (conflictingAppointment) {
      return res.status(409).json({
        success: false,
        message: "This time slot is already booked. Please choose another time."
      });
    }

    // Save appointment
    const slotKeys = generateSlotKeys(start, end);

    const appointment = await Appointment.create({
        customer: customerId,
        service: serviceId,
        startTime: start,
        endTime: end,
        slotKeys,
        notes
});

    return res.status(201).json({
      success: true,
      message: "Appointment booked successfully",
      data: appointment
    });

  } catch (error) {
    if (error.code === 11000) {
    return res.status(500).json({
      success: false,
       message: "This time slot is already booked. Please choose another time."
    });
  }
     return res.status(500).json({
        success: false,
        message: error.message
    });
  }
}); 


// 2. Get all appointments
router.get("/", async (req, res) => {
  try {
    const appointments = await Appointment.find()
      .populate("customer", "name phone email")
      .populate("service", "name price durationMinutes")
      .sort({ startTime: 1 });

    res.status(200).json({
      success: true,
      count: appointments.length,
      data: appointments
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});


// 3. Update an appointment

// 3. Update an appointment
router.put("/:id", async (req, res) => {
  try {
    const { startTime, notes } = req.body;

    const appointment = await Appointment.findById(req.params.id);

    if (!appointment) {
      return res.status(404).json({
        success: false,
        message: "Appointment not found"
      });
    }

    if (
      appointment.status === "cancelled" ||
      appointment.status === "completed"
    ) {
      return res.status(400).json({
        success: false,
        message: "This appointment cannot be updated"
      });
    }

    let newStart = appointment.startTime;
    let newEnd = appointment.endTime;

    if (startTime !== undefined) {
      if (typeof startTime !== "string") {
        return res.status(400).json({
          success: false,
          message: "Please provide a valid appointment time"
        });
      }

      newStart = new Date(startTime);

      if (
        Number.isNaN(newStart.getTime()) ||
        newStart <= new Date()
      ) {
        return res.status(400).json({
          success: false,
          message: "Please provide a valid future appointment time"
        });
      }

      // Enforce 30-minute intervals
      if (newStart.getTime() % (30 * 60 * 1000) !== 0) {
        return res.status(400).json({
          success: false,
          message: "Appointment start time must be on a 30-minute interval"
        });
      }

      const service = await Service.findById(appointment.service);

      if (!service || !service.isActive) {
        return res.status(404).json({
          success: false,
          message: "Active service not found"
        });
      }

      newEnd = new Date(
        newStart.getTime() + service.durationMinutes * 60 * 1000
      );

      // Check overlapping appointments
      const conflict = await Appointment.findOne({
        _id: { $ne: appointment._id },
        status: { $ne: "cancelled" },
        startTime: { $lt: newEnd },
        endTime: { $gt: newStart }
      });

      if (conflict) {
        return res.status(409).json({
          success: false,
          message: "The requested time is already booked"
        });
      }
    }

    // Generate reserved slots for the updated appointment
    const slotKeys = generateSlotKeys(newStart, newEnd);

    appointment.startTime = newStart;
    appointment.endTime = newEnd;
    appointment.slotKeys = slotKeys;

    if (notes !== undefined) {
      appointment.notes = notes;
    }

    await appointment.save();

    return res.status(200).json({
      success: true,
      message: "Appointment updated successfully",
      data: appointment
    });

  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "This time slot is already booked. Please choose another time."
      });
    }

    return res.status(400).json({
      success: false,
      message: error.message
    });
  }
});

// 4. Cancel an appointment

// 4. Cancel an appointment
router.patch("/:id/cancel", async (req, res) => {
  try {
    const appointment = await Appointment.findById(req.params.id);

    if (!appointment) {
      return res.status(404).json({
        success: false,
        message: "Appointment not found"
      });
    }

    if (appointment.status === "cancelled") {
      return res.status(400).json({
        success: false,
        message: "Appointment is already cancelled"
      });
    }

    if (appointment.status === "completed") {
      return res.status(400).json({
        success: false,
        message: "Completed appointments cannot be cancelled"
      });
    }

    appointment.status = "cancelled";
    appointment.slotKeys = undefined;
    await appointment.save();

    return res.status(200).json({
      success: true,
      message: "Appointment cancelled successfully",
      data: appointment
    });

  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message
    });
  }
});


// CHECK APPOINTMENT AVAILABILITY
router.get("/availability", async (req, res) => {
  try {
    const { date, serviceId } = req.query;

    if (!date || !serviceId) {
      return res.status(400).json({
        success: false,
        message: "Please provide date and serviceId"
      });
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return res.status(400).json({
        success: false,
        message: "Date must be in YYYY-MM-DD format"
      });
    }

    if (!mongoose.isValidObjectId(serviceId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid service ID"
      });
    }

    const service = await Service.findById(serviceId);

    if (!service || !service.isActive) {
      return res.status(404).json({
        success: false,
        message: "Active service not found"
      });
    }

    const settings = await BusinessSettings.findOne();

    if (!settings) {
      return res.status(404).json({
        success: false,
        message: "Business settings not found"
      });
    }

    // Interpret the requested date in the business timezone.
    const dateParts = date.split("-").map(Number);
    const [year, month, day] = dateParts;

    const dateCheck = new Date(Date.UTC(year, month - 1, day));

    if (
      dateCheck.getUTCFullYear() !== year ||
      dateCheck.getUTCMonth() !== month - 1 ||
      dateCheck.getUTCDate() !== day
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid calendar date"
      });
    }

    const weekday = dateCheck.getUTCDay();

    if (!settings.workingDays.includes(weekday)) {
      return res.status(200).json({
        success: true,
        available: false,
        message: "Salon is closed on this day",
        slots: []
      });
    }

    // Convert business-local time to UTC.
    const timeZone = settings.timezone;

    const getUtcOffset = (instant) => {
      const parts = new Intl.DateTimeFormat("en-US", {
        timeZone,
        timeZoneName: "longOffset",
        hour: "2-digit"
      }).formatToParts(instant);

      const offset = parts.find(
        (part) => part.type === "timeZoneName"
      )?.value;

      const match = offset?.match(/GMT([+-])(\d{2}):?(\d{2})/);

      if (!match) return 0;

      const minutes = Number(match[2]) * 60 + Number(match[3]);

      return match[1] === "+" ? minutes : -minutes;
    };

    const localTimeToUtc = (hours, minutes) => {
      const localAsUtc = Date.UTC(
        year,
        month - 1,
        day,
        hours,
        minutes
      );

      const firstOffset = getUtcOffset(new Date(localAsUtc));
      let utcTime = localAsUtc - firstOffset * 60000;

      const secondOffset = getUtcOffset(new Date(utcTime));

      if (secondOffset !== firstOffset) {
        utcTime = localAsUtc - secondOffset * 60000;
      }

      return new Date(utcTime);
    };

    const parseTime = (time) => {
      const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);

      if (!match) {
        throw new Error("Business hours must use HH:mm format");
      }

      return {
        hours: Number(match[1]),
        minutes: Number(match[2])
      };
    };

    const opening = parseTime(settings.openingTime);
    const closing = parseTime(settings.closingTime);

    const openingMinutes = opening.hours * 60 + opening.minutes;
    const closingMinutes = closing.hours * 60 + closing.minutes;

    if (closingMinutes <= openingMinutes) {
      return res.status(400).json({
        success: false,
        message: "Invalid business opening and closing times"
      });
    }

    const openingDate = localTimeToUtc(
      opening.hours,
      opening.minutes
    );

    const closingDate = localTimeToUtc(
      closing.hours,
      closing.minutes
    );

    const now = new Date();

    if (closingDate <= now) {
      return res.status(200).json({
        success: true,
        available: false,
        message: "No remaining appointment slots for this date",
        slots: []
      });
    }

    const appointments = await Appointment.find({
      status: { $nin: ["cancelled"] },
      startTime: { $lt: closingDate },
      endTime: { $gt: openingDate }
    });

    const slots = [];

    for (
      let minutes = openingMinutes;
      minutes + service.durationMinutes <= closingMinutes;
      minutes += 30
    ) {
      const slotHours = Math.floor(minutes / 60);
      const slotMinutes = minutes % 60;

      const startTime = localTimeToUtc(slotHours, slotMinutes);

      const endTime = new Date(
        startTime.getTime() + service.durationMinutes * 60000
      );

      if (startTime <= now) continue;

      const isBooked = appointments.some((appointment) => {
        return (
          appointment.startTime < endTime &&
          appointment.endTime > startTime
        );
      });

      slots.push({
        time: `${String(slotHours).padStart(2, "0")}:${String(slotMinutes).padStart(2, "0")}`,
        startTime: startTime.toISOString(),
        endTime: endTime.toISOString(),
        available: !isBooked
      });
    }

    res.status(200).json({
      success: true,
      date,
      service: service.name,
      durationMinutes: service.durationMinutes,
      timezone: settings.timezone,
      slots
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});


export default router;

