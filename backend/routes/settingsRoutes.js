
import express from "express";
import BusinessSettings from "../models/BusinessSettings.js";

const router = express.Router();

// GET business settings
router.get("/", async (req, res) => {
  try {
    let settings = await BusinessSettings.findOne();

    if (!settings) {
      settings = await BusinessSettings.create({});
    }

    res.status(200).json({
      success: true,
      message: "Business settings retrieved successfully",
      data: settings
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

// UPDATE business settings
router.put("/", async (req, res) => {
  try {
    const {
      businessName,
      businessType,
      brandColor,
      openingTime,
      closingTime,
      workingDays,
      timezone
    } = req.body;

    let settings = await BusinessSettings.findOne();

    if (!settings) {
      settings = new BusinessSettings();
    }

    if (businessName !== undefined) settings.businessName = businessName;
    if (businessType !== undefined) settings.businessType = businessType;
    if (brandColor !== undefined) settings.brandColor = brandColor;
    if (openingTime !== undefined) settings.openingTime = openingTime;
    if (closingTime !== undefined) settings.closingTime = closingTime;
    if (workingDays !== undefined) settings.workingDays = workingDays;
    if (timezone !== undefined) settings.timezone = timezone;

    await settings.save();

    res.status(200).json({
      success: true,
      message: "Business settings updated successfully",
      data: settings
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message
    });
  }
});

export default router;

