
import express from "express";
import Customer from "../models/Customer.js";
import Appointment from "../models/Appointment.js";

const router = express.Router();

// 1. Register a new customer
router.post("/", async (req, res) => {
  try {
    const { name, phone, email, notes } = req.body;

    if (!name || !phone) {
      return res.status(400).json({
        success: false,
        message: "Customer name and phone are required"
      });
    }

    const existingCustomer = await Customer.findOne({ phone });

    if (existingCustomer) {
      return res.status(409).json({
        success: false,
        message: "Customer with this phone number already exists"
      });
    }

    const customer = await Customer.create({
      name,
      phone,
      email,
      notes
    });

    res.status(201).json({
      success: true,
      message: "Customer registered successfully",
      data: customer
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

// 2. Get all customers
router.get("/", async (req, res) => {
  try {
    const customers = await Customer.find()
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: customers.length,
      data: customers
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

// 3. Get customer by ID
router.get("/:id", async (req, res) => {
  try {
    const customer = await Customer.findById(req.params.id);

    if (!customer) {
      return res.status(404).json({
        success: false,
        message: "Customer not found"
      });
    }

    res.status(200).json({
      success: true,
      data: customer
    });

  } catch (error) {
    res.status(400).json({
      success: false,
      message: "Invalid customer ID"
    });
  }
});

// 4. Update customer
router.put("/:id", async (req, res) => {
  try {
    const customer = await Customer.findByIdAndUpdate(
      req.params.id,
      req.body,
      {
        new: true,
        runValidators: true
      }
    );

    if (!customer) {
      return res.status(404).json({
        success: false,
        message: "Customer not found"
      });
    }

    res.status(200).json({
      success: true,
      message: "Customer updated successfully",
      data: customer
    });

  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message
    });
  }
});


// GET CUSTOMER APPOINTMENT HISTORY
router.get("/:id/history", async (req, res) => {
  try {
    const customer = await Customer.findById(req.params.id);

    if (!customer) {
      return res.status(404).json({
        success: false,
        message: "Customer not found"
      });
    }

    const appointments = await Appointment.find({
      customer: customer._id
    })
      .populate("service", "name price durationMinutes")
      .sort({ startTime: -1 });

    return res.status(200).json({
      success: true,
      customer: {
        _id: customer._id,
        name: customer.name,
        phone: customer.phone,
        email: customer.email
      },
      count: appointments.length,
      appointments
    });

  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to retrieve customer history",
      error: error.message
    });
  }
});
export default router;
