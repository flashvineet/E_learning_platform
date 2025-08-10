// routes/courses.js
const express = require('express');
const { body, validationResult, query } = require('express-validator');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const Course = require('../models/Course');
const User = require('../models/User');
const Progress = require('../models/Progress');
const auth = require('../middleware/auth');
const upload = require('../middleware/upload');
const jwt = require('jsonwebtoken');


const router = express.Router();

// @route   GET /api/courses
// @desc    Get all courses with filtering and pagination
// @access  Public
router.get('/', [
    query('page').optional().isInt({ min: 1 }),
    query('limit').optional().isInt({ min: 1, max: 50 }),
    query('category').optional().isString(),
    query('search').optional().isString(),
    query('sortBy').optional().isIn(['createdAt', 'rating', 'price', 'title']),
    query('sortOrder').optional().isIn(['asc', 'desc'])
], async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({
                success: false,
                errors: errors.array()
            });
        }

        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 12;
        const skip = (page - 1) * limit;
        const { category, search, sortBy = 'createdAt', sortOrder = 'desc' } = req.query;

        // Build filter object
        const filter = { isPublished: true };
        
        if (category && category !== 'all') {
            filter.category = category;
        }
        
        if (search) {
            filter.$or = [
                { title: { $regex: search, $options: 'i' } },
                { description: { $regex: search, $options: 'i' } },
                { tags: { $in: [new RegExp(search, 'i')] } }
            ];
        }

        // Build sort object
        const sort = {};
        sort[sortBy] = sortOrder === 'asc' ? 1 : -1;

        const courses = await Course.find(filter)
            .populate('instructor', 'name avatar')
            .select('-lessons') // Exclude lessons from list view
            .sort(sort)
            .skip(skip)
            .limit(limit);

        const total = await Course.countDocuments(filter);
        const totalPages = Math.ceil(total / limit);

        res.json({
            success: true,
            courses,
            pagination: {
                currentPage: page,
                totalPages,
                totalCourses: total,
                hasNextPage: page < totalPages,
                hasPrevPage: page > 1
            }
        });
    } catch (error) {
        console.error('Get courses error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error'
        });
    }
});

// @route   GET /api/courses/:id
// @desc    Get single course by ID
// @access  Public
router.get('/:id', async (req, res) => {
    try {
        const course = await Course.findById(req.params.id)
            .populate('instructor', 'name avatar email')
            .populate('reviews.student', 'name avatar');

        if (!course) {
            return res.status(404).json({
                success: false,
                message: 'Course not found'
            });
        }

        // If user is authenticated, check enrollment status
        let isEnrolled = false;
        let userProgress = null;

        if (req.headers.authorization) {
            try {
                const token = req.headers.authorization.split(' ')[1];
                const decoded = jwt.verify(token, process.env.JWT_SECRET || 'your-secret-key');
                
                const user = await User.findById(decoded.userId);
                if (user) {
                    isEnrolled = user.enrolledCourses.some(
                        enrollment => enrollment.course.toString() === course._id.toString()
                    );

                    if (isEnrolled) {
                        userProgress = await Progress.findOne({
                            student: user._id,
                            course: course._id
                        });
                    }
                }
            } catch (tokenError) {
                // Invalid token, continue as unauthenticated user
            }
        }

        const courseData = course.toObject();
        courseData.isEnrolled = isEnrolled;
        courseData.userProgress = userProgress;

        // Hide lesson content if not enrolled
        if (!isEnrolled) {
            courseData.lessons = courseData.lessons.map(lesson => ({
                _id: lesson._id,
                title: lesson.title,
                duration: lesson.duration,
                order: lesson.order
            }));
        }

        res.json({
            success: true,
            course: courseData
        });
    } catch (error) {
        console.error('Get course error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error'
        });
    }
});

// @route   POST /api/courses
// @desc    Create a new course
// @access  Private (Instructor only)
router.post('/', auth, upload.fields([
    { name: 'thumbnail', maxCount: 1 },
    { name: 'video', maxCount: 1 },
    { name: 'pdf', maxCount: 1 }
]), [
    body('title').notEmpty().withMessage('Title is required'),
    body('description').notEmpty().withMessage('Description is required'),
    body('category').isIn(['Programming', 'Design', 'Business', 'Marketing', 'Other']).withMessage('Invalid category'),
    body('price').isFloat({ min: 0 }).withMessage('Price must be a positive number')
], async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({
                success: false,
                errors: errors.array()
            });
        }

        // Check if user is instructor
        const user = await User.findById(req.user.userId);
        if (user.role !== 'instructor') {
            return res.status(403).json({
                success: false,
                message: 'Only instructors can create courses'
            });
        }

        const {
            title,
            description,
            category,
            price,
            tags,
            requirements,
            whatYouWillLearn,
            lessons
        } = req.body;

        // Handle file uploads
        const courseData = {
            title,
            description,
            category,
            price: parseFloat(price),
            instructor: req.user.userId,
            tags: tags ? JSON.parse(tags) : [],
            requirements: requirements ? JSON.parse(requirements) : [],
            whatYouWillLearn: whatYouWillLearn ? JSON.parse(whatYouWillLearn) : [],
            lessons: lessons ? JSON.parse(lessons) : []
        };

        // Add file paths if uploaded
        if (req.files) {
            if (req.files.thumbnail) {
                courseData.thumbnail = req.files.thumbnail[0].path;
            }
            if (req.files.video) {
                courseData.videoUrl = req.files.video[0].path;
            }
            if (req.files.pdf) {
                courseData.pdfUrl = req.files.pdf[0].path;
            }
        }

        const course = new Course(courseData);
        await course.save();

        // Add to user's created courses
        await User.findByIdAndUpdate(req.user.userId, {
            $push: { createdCourses: course._id }
        });

        await course.populate('instructor', 'name avatar');

        res.status(201).json({
            success: true,
            message: 'Course created successfully',
            course
        });
    } catch (error) {
        console.error('Create course error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error'
        });
    }
});

// @route   PUT /api/courses/:id
// @desc    Update course
// @access  Private (Instructor only - own courses)
router.put('/:id', auth, upload.fields([
    { name: 'thumbnail', maxCount: 1 },
    { name: 'video', maxCount: 1 },
    { name: 'pdf', maxCount: 1 }
]), async (req, res) => {
    try {
        const course = await Course.findById(req.params.id);
        if (!course) {
            return res.status(404).json({
                success: false,
                message: 'Course not found'
            });
        }

        // Check if user is the instructor of this course
        if (course.instructor.toString() !== req.user.userId) {
            return res.status(403).json({
                success: false,
                message: 'Not authorized to update this course'
            });
        }

        const updateData = {};
        const allowedFields = ['title', 'description', 'category', 'price', 'tags', 'requirements', 'whatYouWillLearn', 'lessons', 'isPublished'];
        
        allowedFields.forEach(field => {
            if (req.body[field] !== undefined) {
                if (['tags', 'requirements', 'whatYouWillLearn', 'lessons'].includes(field)) {
                    updateData[field] = JSON.parse(req.body[field]);
                } else if (field === 'price') {
                    updateData[field] = parseFloat(req.body[field]);
                } else {
                    updateData[field] = req.body[field];
                }
            }
        });

        // Handle file uploads
        if (req.files) {
            if (req.files.thumbnail) {
                updateData.thumbnail = req.files.thumbnail[0].path;
            }
            if (req.files.video) {
                updateData.videoUrl = req.files.video[0].path;
            }
            if (req.files.pdf) {
                updateData.pdfUrl = req.files.pdf[0].path;
            }
        }

        const updatedCourse = await Course.findByIdAndUpdate(
            req.params.id,
            updateData,
            { new: true }
        ).populate('instructor', 'name avatar');

        res.json({
            success: true,
            message: 'Course updated successfully',
            course: updatedCourse
        });
    } catch (error) {
        console.error('Update course error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error'
        });
    }
});

// @route   DELETE /api/courses/:id
// @desc    Delete course
// @access  Private (Instructor only - own courses)
router.delete('/:id', auth, async (req, res) => {
    try {
        const course = await Course.findById(req.params.id);
        if (!course) {
            return res.status(404).json({
                success: false,
                message: 'Course not found'
            });
        }

        // Check if user is the instructor of this course
        if (course.instructor.toString() !== req.user.userId) {
            return res.status(403).json({
                success: false,
                message: 'Not authorized to delete this course'
            });
        }

        // Check if there are enrolled students
        if (course.enrolledStudents.length > 0) {
            return res.status(400).json({
                success: false,
                message: 'Cannot delete course with enrolled students'
            });
        }

        await Course.findByIdAndDelete(req.params.id);

        // Remove from user's created courses
        await User.findByIdAndUpdate(req.user.userId, {
            $pull: { createdCourses: course._id }
        });

        res.json({
            success: true,
            message: 'Course deleted successfully'
        });
    } catch (error) {
        console.error('Delete course error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error'
        });
    }
});

// @route   POST /api/courses/:id/enroll
// @desc    Enroll in a course
// @access  Private
router.post('/:id/enroll', auth, async (req, res) => {
    try {
        const course = await Course.findById(req.params.id);
        if (!course) {
            return res.status(404).json({
                success: false,
                message: 'Course not found'
            });
        }

        if (!course.isPublished) {
            return res.status(400).json({
                success: false,
                message: 'Course is not published yet'
            });
        }

        const user = await User.findById(req.user.userId);
        
        // Check if already enrolled
        const isEnrolled = user.enrolledCourses.some(
            enrollment => enrollment.course.toString() === course._id.toString()
        );

        if (isEnrolled) {
            return res.status(400).json({
                success: false,
                message: 'Already enrolled in this course'
            });
        }

        // Add to user's enrolled courses
        user.enrolledCourses.push({
            course: course._id,
            enrolledAt: new Date(),
            progress: 0
        });
        await user.save();

        // Add to course's enrolled students
        course.enrolledStudents.push({
            student: user._id,
            enrolledAt: new Date()
        });
        await course.save();

        // Create progress record
        const progress = new Progress({
            student: user._id,
            course: course._id,
            completedLessons: [],
            overallProgress: 0
        });
        await progress.save();

        res.json({
            success: true,
            message: 'Enrolled in course successfully'
        });
    } catch (error) {
        console.error('Enroll course error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error'
        });
    }
});

// @route   POST /api/courses/:id/unenroll
// @desc    Unenroll from a course
// @access  Private
router.post('/:id/unenroll', auth, async (req, res) => {
    try {
        const course = await Course.findById(req.params.id);
        if (!course) {
            return res.status(404).json({
                success: false,
                message: 'Course not found'
            });
        }

        const user = await User.findById(req.user.userId);
        
        // Remove from user's enrolled courses
        user.enrolledCourses = user.enrolledCourses.filter(
            enrollment => enrollment.course.toString() !== course._id.toString()
        );
        await user.save();

        // Remove from course's enrolled students
        course.enrolledStudents = course.enrolledStudents.filter(
            enrollment => enrollment.student.toString() !== user._id.toString()
        );
        await course.save();

        // Remove progress record
        await Progress.findOneAndDelete({
            student: user._id,
            course: course._id
        });

        res.json({
            success: true,
            message: 'Unenrolled from course successfully'
        });
    } catch (error) {
        console.error('Unenroll course error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error'
        });
    }
});

// @route   POST /api/courses/:id/review
// @desc    Add a review to a course
// @access  Private
router.post('/:id/review', auth, [
    body('rating').isInt({ min: 1, max: 5 }).withMessage('Rating must be between 1 and 5'),
    body('comment').optional().isString()
], async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({
                success: false,
                errors: errors.array()
            });
        }

        const { rating, comment } = req.body;
        const course = await Course.findById(req.params.id);
        
        if (!course) {
            return res.status(404).json({
                success: false,
                message: 'Course not found'
            });
        }

        const user = await User.findById(req.user.userId);
        
        // Check if user is enrolled
        const isEnrolled = user.enrolledCourses.some(
            enrollment => enrollment.course.toString() === course._id.toString()
        );

        if (!isEnrolled) {
            return res.status(400).json({
                success: false,
                message: 'You must be enrolled to review this course'
            });
        }

        // Check if user already reviewed
        const existingReview = course.reviews.find(
            review => review.student.toString() === user._id.toString()
        );

        if (existingReview) {
            // Update existing review
            existingReview.rating = rating;
            existingReview.comment = comment;
            existingReview.createdAt = new Date();
        } else {
            // Add new review
            course.reviews.push({
                student: user._id,
                rating,
                comment,
                createdAt: new Date()
            });
        }

        // Update course rating
        course.updateRating();
        await course.save();

        await course.populate('reviews.student', 'name avatar');

        res.json({
            success: true,
            message: existingReview ? 'Review updated successfully' : 'Review added successfully',
            course
        });
    } catch (error) {
        console.error('Add review error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error'
        });
    }
});

// @route   GET /api/courses/instructor/:instructorId
// @desc    Get courses by instructor
// @access  Public
router.get('/instructor/:instructorId', async (req, res) => {
    try {
        const courses = await Course.find({
            instructor: req.params.instructorId,
            isPublished: true
        })
        .populate('instructor', 'name avatar')
        .select('-lessons')
        .sort({ createdAt: -1 });

        res.json({
            success: true,
            courses
        });
    } catch (error) {
        console.error('Get instructor courses error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error'
        });
    }
});

// @route   GET /api/courses/categories/list
// @desc    Get all course categories
// @access  Public
router.get('/categories/list', async (req, res) => {
    try {
        const categories = await Course.distinct('category', { isPublished: true });
        
        res.json({
            success: true,
            categories
        });
    } catch (error) {
        console.error('Get categories error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error'
        });
    }
});

module.exports = router;