
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
require('dotenv').config();

const User = require('../models/User');
const Course = require('../models/Course');

const seedData = async () => {
    try {
        console.log('Connecting to MongoDB...');
        await mongoose.connect(process.env.MONGODB_URI);
        
        // Clear existing data
        console.log('Clearing existing data...');
        await User.deleteMany({});
        await Course.deleteMany({});
        
        // Create sample users
        console.log('Creating sample users...');
        const hashedPassword = await bcrypt.hash('password123', 10);
        
        const users = await User.create([
            {
                name: 'John Doe',
                email: 'john@example.com',
                username: 'johndoe',
                password: hashedPassword,
                role: 'student'
            },
            {
                name: 'Jane Smith',
                email: 'jane@example.com',
                username: 'janesmith',
                password: hashedPassword,
                role: 'instructor'
            },
            {
                name: 'Mike Johnson',
                email: 'mike@example.com',
                username: 'mikejohnson',
                password: hashedPassword,
                role: 'instructor'
            }
        ]);
        
        // Create sample courses
        console.log('Creating sample courses...');
        const courses = await Course.create([
            {
                title: 'Complete JavaScript Course',
                description: 'Master JavaScript from basics to advanced concepts including ES6+, async programming, and modern frameworks.',
                thumbnail: '📚',
                category: 'Programming',
                price: 99.99,
                instructor: users[1]._id,
                lessons: [
                    {
                        title: 'Introduction to JavaScript',
                        content: 'Welcome to JavaScript! Learn the basics of programming.',
                        order: 1,
                        duration: 15
                    },
                    {
                        title: 'Variables and Data Types',
                        content: 'Understanding different data types in JavaScript.',
                        order: 2,
                        duration: 20
                    },
                    {
                        title: 'Functions and Scope',
                        content: 'Creating reusable code with functions.',
                        order: 3,
                        duration: 25
                    }
                ],
                isPublished: true,
                tags: ['javascript', 'programming', 'web development'],
                whatYouWillLearn: [
                    'JavaScript fundamentals',
                    'Modern ES6+ features',
                    'Asynchronous programming',
                    'DOM manipulation'
                ]
            },
            {
                title: 'UI/UX Design Fundamentals',
                description: 'Learn the principles of user interface and user experience design with hands-on projects.',
                thumbnail: '🎨',
                category: 'Design',
                price: 79.99,
                instructor: users[2]._id,
                lessons: [
                    {
                        title: 'Design Principles',
                        content: 'Understanding fundamental design principles.',
                        order: 1,
                        duration: 30
                    },
                    {
                        title: 'Color Theory',
                        content: 'How to use colors effectively in design.',
                        order: 2,
                        duration: 25
                    }
                ],
                isPublished: true,
                tags: ['design', 'ui', 'ux', 'principles'],
                whatYouWillLearn: [
                    'Design fundamentals',
                    'Color theory',
                    'Typography',
                    'User research methods'
                ]
            }
        ]);
        
        console.log('Sample data created successfully!');
        console.log(`Created ${users.length} users and ${courses.length} courses`);
        
        process.exit(0);
    } catch (error) {
        console.error('Error seeding data:', error);
        process.exit(1);
    }
};

seedData();