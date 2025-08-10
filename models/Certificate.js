// models/Certificate.js
const mongoose = require('mongoose');

const certificateSchema = new mongoose.Schema({
    student: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    course: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Course',
        required: true
    },
    instructor: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    completionDate: {
        type: Date,
        default: Date.now
    },
    certificateId: {
        type: String,
        unique: true,
        required: true
    },
    pdfPath: String,
    isVerified: {
        type: Boolean,
        default: true
    }
}, {
    timestamps: true
});

// Generate certificate ID before saving
certificateSchema.pre('save', function(next) {
    if (!this.certificateId) {
        this.certificateId = `CERT-${Date.now()}-${Math.random().toString(36).substr(2, 9).toUpperCase()}`;
    }
    next();
});

module.exports = mongoose.model('Certificate', certificateSchema);