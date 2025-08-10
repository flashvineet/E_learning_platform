// API Configuration
const API_BASE_URL = window.location.origin + '/api';

// API Service Class
class APIService {
    constructor() {
        this.token = localStorage.getItem('token');
    }

    // Helper method for API requests
    async request(endpoint, options = {}) {
        const url = `${API_BASE_URL}${endpoint}`;
        const headers = {
            'Content-Type': 'application/json',
            ...options.headers
        };

        if (this.token) {
            headers.Authorization = `Bearer ${this.token}`;
        }

        try {
            const response = await fetch(url, {
                ...options,
                headers
            });

            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.message || `HTTP error! status: ${response.status}`);
            }

            return await response.json();
        } catch (error) {
            console.error('API Error:', error);
            throw error;
        }
    }

    // Authentication methods
    async login(credentials) {
        const result = await this.request('/auth/login', {
            method: 'POST',
            body: JSON.stringify(credentials)
        });
        
        if (result.token) {
            this.token = result.token;
            localStorage.setItem('token', result.token);
        }
        
        return result;
    }

    async register(userData) {
        return await this.request('/auth/register', {
            method: 'POST',
            body: JSON.stringify(userData)
        });
    }

    async logout() {
        localStorage.removeItem('token');
        this.token = null;
        return { success: true };
    }

    async getProfile() {
        return await this.request('/auth/profile');
    }

    // Course methods
    async getCourses() {
        return await this.request('/courses');
    }

    async getCourse(id) {
        return await this.request(`/courses/${id}`);
    }

    async createCourse(courseData) {
        return await this.request('/courses', {
            method: 'POST',
            body: JSON.stringify(courseData)
        });
    }

    async updateCourse(id, courseData) {
        return await this.request(`/courses/${id}`, {
            method: 'PUT',
            body: JSON.stringify(courseData)
        });
    }

    async deleteCourse(id) {
        return await this.request(`/courses/${id}`, {
            method: 'DELETE'
        });
    }

    // Enrollment methods
    async enroll(courseId) {
        return await this.request('/enrollments', {
            method: 'POST',
            body: JSON.stringify({ courseId })
        });
    }

    async getEnrollments() {
        return await this.request('/enrollments');
    }

    async updateProgress(courseId, progress) {
        return await this.request(`/enrollments/${courseId}/progress`, {
            method: 'PUT',
            body: JSON.stringify({ progress })
        });
    }

    // File upload method
    async uploadFile(file, type = 'course') {
        const formData = new FormData();
        formData.append('file', file);
        formData.append('type', type);

        return await fetch(`${API_BASE_URL}/courses/upload`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${this.token}`
            },
            body: formData
        }).then(res => res.json());
    }

    // Progress tracking
    async markLessonComplete(courseId, lessonId) {
        return await this.request(`/courses/${courseId}/lessons/${lessonId}/complete`, {
            method: 'POST'
        });
    }

    // Certificates
    async getCertificates() {
        return await this.request('/certificates');
    }

    async generateCertificate(courseId) {
        return await this.request(`/certificates/generate/${courseId}`, {
            method: 'POST'
        });
    }
}

// Global API instance
const api = new APIService();