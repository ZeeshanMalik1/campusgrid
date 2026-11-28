import axios from 'axios';

const API_BASE_URL = '/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Attach JWT token from localStorage to every request
api.interceptors.request.use(
  (config) => {
    if (typeof window !== 'undefined') {
      const token = localStorage.getItem('campusgrid.token');
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor for error handling
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response && error.response.status === 401) {
      console.warn('[API] 401 Unauthorized received');
    }
    return Promise.reject(error);
  }
);

export const authAPI = {
  getStatus: async () => {
    const { data } = await api.get('/auth/status');
    return data;
  },
  setupAdmin: async (payload) => {
    const { data } = await api.post('/auth/setup', payload);
    return data;
  },
  login: async (identifier, password) => {
    const { data } = await api.post('/auth/login', { identifier, password });
    return data;
  },
  getMe: async () => {
    const { data } = await api.get('/auth/me');
    return data;
  },
};

export const adminAPI = {
  // Users
  getUsers: async (params = {}) => {
    const { data } = await api.get('/admin/users', { params });
    return data;
  },
  createUser: async (userData) => {
    const { data } = await api.post('/admin/users', userData);
    return data;
  },
  updateUser: async (id, userData) => {
    const { data } = await api.put(`/admin/users/${id}`, userData);
    return data;
  },
  deleteUser: async (id) => {
    const { data } = await api.delete(`/admin/users/${id}`);
    return data;
  },

  // Courses
  getCourses: async () => {
    const { data } = await api.get('/admin/courses');
    return data;
  },
  createCourse: async (courseData) => {
    const { data } = await api.post('/admin/courses', courseData);
    return data;
  },
  updateCourse: async (id, courseData) => {
    const { data } = await api.put(`/admin/courses/${id}`, courseData);
    return data;
  },
  deleteCourse: async (id) => {
    const { data } = await api.delete(`/admin/courses/${id}`);
    return data;
  },

  // Rooms
  getRooms: async () => {
    const { data } = await api.get('/admin/rooms');
    return data;
  },
  createRoom: async (roomData) => {
    const { data } = await api.post('/admin/rooms', roomData);
    return data;
  },
  updateRoom: async (id, roomData) => {
    const { data } = await api.put(`/admin/rooms/${id}`, roomData);
    return data;
  },
  deleteRoom: async (id) => {
    const { data } = await api.delete(`/admin/rooms/${id}`);
    return data;
  },

  // Timetable
  getMasterTimetable: async () => {
    const { data } = await api.get('/admin/timetable');
    return data;
  },
  createEntry: async (entryData) => {
    const { data } = await api.post('/admin/timetable/entry', entryData);
    return data;
  },
  updateEntry: async (id, entryData) => {
    const { data } = await api.put(`/admin/timetable/entry/${id}`, entryData);
    return data;
  },
  deleteEntry: async (id) => {
    const { data } = await api.delete(`/admin/timetable/entry/${id}`);
    return data;
  },
  uploadTimetable: async (formData) => {
    const { data } = await api.post('/admin/timetable/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data;
  },
  publishTimetable: async (isPublished = true) => {
    const { data } = await api.post('/admin/timetable/publish', { isPublished });
    return data;
  },
};

export const teacherAPI = {
  getTimetable: async () => {
    const { data } = await api.get('/teacher/timetable');
    return data;
  },
  getStudents: async () => {
    const { data } = await api.get('/teacher/students');
    return data;
  },
  sendMessage: async (messageData) => {
    const { data } = await api.post('/teacher/messages', messageData);
    return data;
  },
  getMessages: async () => {
    const { data } = await api.get('/teacher/messages');
    return data;
  },
  updateClassStatus: async (id, statusData) => {
    const { data } = await api.patch(`/teacher/class/${id}/status`, statusData);
    return data;
  },
};

export const studentAPI = {
  getTimetable: async () => {
    const { data } = await api.get('/student/timetable');
    return data;
  },
  uploadTimetable: async (formData) => {
    const { data } = await api.post('/student/timetable/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data;
  },
  getConflicts: async () => {
    const { data } = await api.get('/student/conflicts');
    return data;
  },
  getMessages: async () => {
    const { data } = await api.get('/student/messages');
    return data;
  },
};

export const publicAPI = {
  getHealth: async () => {
    const { data } = await api.get('/health');
    return data;
  },
  getTimetable: async (params = {}) => {
    const { data } = await api.get('/public/timetable', { params });
    return data;
  },
  getRooms: async () => {
    const { data } = await api.get('/public/rooms');
    return data;
  },
  getCourses: async () => {
    const { data } = await api.get('/public/courses');
    return data;
  },
  downloadTemplateUrl: () => `${API_BASE_URL}/public/template`,
};

export default api;
