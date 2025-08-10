// routes/enrollments.js
const express = require('express');
const Course = require('../models/Course');
const User = require('../models/User');
const Progress = require('../models/Progress');
const Certificate = require('../models/Certificate');
const auth = require('../middleware/auth');

const router = express.Router();

// @route   POST /api/enrollments/:courseId/progress/:lessonId
// @desc    Mark lesson as complete
// @access  Private
router.post('/:courseId/progress/:lessonId', auth, async (req, res) => {
    try {
        const { courseId, lessonId } = req.params;
        const userId = req.user.userId;

        const course = await Course.findById(courseId);
        if (!course) {
            return res.status(404).json({
                success: false,
                message: 'Course not found'
            });
        }

        // Check if user is enrolled
        const user = await User.findById(userId);
        const enrollment = user.enrolledCourses.find(
            e => e.course.toString() === courseId
        );

        if (!enrollment) {
            return res.status(400).json({
                success: false,
                message: 'Not enrolled in this course'
            });
        }

        // Find or create progress record
        let progress = await Progress.findOne({
            student: userId,
            course: courseId
        });

        if (!progress) {
            progress = new Progress({
                student: userId,
                course: courseId,
                completedLessons: [],
                overallProgress: 0
            });
        }

        // Check if lesson already completed
        const isCompleted = progress.completedLessons.some(
            cl => cl.lesson.toString() === lessonId
        );

        if (!isCompleted) {
            progress.completedLessons.push({
                lesson: lessonId,
                completedAt: new Date()
            });

            // Calculate overall progress
            const totalLessons = course.lessons.length;
            const completedLessons = progress.completedLessons.length;
            progress.overallProgress = Math.round((completedLessons / totalLessons) * 100);

            // Update user's enrollment progress
            enrollment.progress = progress.overallProgress;
            await user.save();

            // If course is 100% complete, generate certificate
            if (progress.overallProgress === 100) {
                const existingCertificate = await Certificate.findOne({
                    student: userId,
                    course: courseId
                });

                if (!existingCertificate) {
                    const certificate = new Certificate({
                        student: userId,
                        course: courseId,
                        instructor: course.instructor,
                        completionDate: new Date()
                    });
                    await certificate.save();

                    // Add to user's certificates
                    user.certificates.push({
                        course: courseId,
                        completedAt: new Date()
                    });
                    await user.save();
                }
            }
        }

        progress.lastAccessedAt = new Date();
        await progress.save();

        res.json({
            success: true,
            message: 'Lesson marked as complete',
            progress: progress.overallProgress,
            certificateEarned: progress.overallProgress === 100
        });
    } catch (error) {
        console.error('Mark lesson complete error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error'
        });
    }
});

// @route   GET /api/enrollments/:courseId/progress
// @desc    Get course progress
// @access  Private
router.get('/:courseId/progress', auth, async (req, res) => {
    try {
        const progress = await Progress.findOne({
            student: req.user.userId,
            course: req.params.courseId
        }).populate('course', 'title lessons');

        if (!progress) {
            return res.status(404).json({
                success: false,
                message: 'Progress not found'
            });
        }

        res.json({
            success: true,
            progress
        });
    } catch (error) {
        console.error('Get progress error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error'
        });
    }
});

module.exports = router;
