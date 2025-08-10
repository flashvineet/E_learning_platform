const express = require('express');
const { body, validationResult } = require('express-validator');
const User = require('../models/User');
const Course = require('../models/Course');
const Progress = require('../models/Progress');
const auth = require('../middleware/auth');
const upload = require('../middleware/upload');

const router = express.Router();

// @route   GET /api/users/dashboard
// @desc    Get user dashboard data
// @access  Private
router.get('/dashboard', auth, async (req, res) => {
    try {
        const user = await User.findById(req.user.userId)
            .populate('enrolledCourses.course', 'title thumbnail instructor')
            .populate('certificates.course', 'title');

        const enrolledCourses = user.enrolledCourses;
        const completedCourses = enrolledCourses.filter(enrollment => enrollment.progress === 100);
        const averageProgress = enrolledCourses.length > 0 
            ? Math.round(enrolledCourses.reduce((sum, course) => sum + course.progress, 0) / enrolledCourses.length)
            : 0;

        const progressDetails = await Progress.find({
            student: req.user.userId
        }).populate('course', 'title lessons');

        res.json({
            success: true,
            dashboard: {
                enrolledCourses,
                completedCourses: completedCourses.length,
                averageProgress,
                progressDetails,
                certificates: user.certificates
            }
        });
    } catch (error) {
        console.error('Dashboard error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error'
        });
    }
});

module.exports = router;
