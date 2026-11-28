import axios from 'axios';

/* ==========================================================================
   OpenRouter AI Planner Service
   Free tier: 500 requests/month with meta-llama/llama-3.1-8b-instruct:free
   ========================================================================== */

const OPENROUTER_BASE = 'https://openrouter.ai/api/v1';
const OPENROUTER_MODEL = 'meta-llama/llama-3.1-8b-instruct:free';

export const planTimetable = async (courses, teachers, rooms) => {
  try {
    const prompt = generatePrompt(courses, teachers, rooms);

    const response = await axios.post(
      `${OPENROUTER_BASE}/chat/completions`,
      {
        model: OPENROUTER_MODEL,
        messages: [
          {
            role: 'system',
            content: 'You are a university timetable planner. Create a conflict-free weekly schedule. Return JSON with timetable array, conflicts array, and suggestions array.'
          },
          {
            role: 'user',
            content: prompt
          }
        ],
        temperature: 0.3,
        max_tokens: 2000,
      },
      {
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${process.env.OPENROUTER_KEY || 'sk-or-free'}`,
        },
      }
    );

    if (response.data?.choices?.[0]?.message?.content) {
      return parseResponse(response.data.choices[0].message.content);
    }
    return { timetable: [], conflicts: [], suggestions: [] };
  } catch (error) {
    console.warn('[AI Planner] AI request failed, using fallback:', error.message);
    return fallbackPlan(courses, teachers, rooms);
  }
};

/* Generate AI prompt from data */
const generatePrompt = (courses, teachers, rooms) => {
  return `Create a weekly timetable for:
  Courses: ${courses.map(c => c.code + ': ' + c.title).join('; ')}
  Teachers: ${teachers.map(t => t.name).join(', ')}
  Rooms: ${rooms.map(r => r.number).join(', ')}
  Generate JSON with: timetable (array), conflicts (array), suggestions (array)`;
};

/* Parse AI response */
const parseResponse = (content) => {
  try {
    let jsonStr = content.trim();
    if (jsonStr.startsWith('```')) {
      const lines = jsonStr.split('\n');
      jsonStr = lines.slice(1, -1).join('\n');
    }
    const parsed = JSON.parse(jsonStr);
    return {
      timetable: parsed.timetable || [],
      conflicts: parsed.conflicts || [],
      suggestions: parsed.suggestions || [],
    };
  } catch (e) {
    console.warn('[AI Planner] Parse error:', e.message);
    return { timetable: [], conflicts: [], suggestions: [] };
  }
};

/* Fallback domain-based planning */
const fallbackPlan = (courses, teachers, rooms) => {
  const timetable = [];
  const usedSlots = new Set();

  courses.forEach((course, i) => {
    const teacher = teachers[i % teachers.length];
    const room = rooms[i % rooms.length];
    const day = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'][i % 5];
    const hour = (i % 4) * 2 + 8; // 08:00, 10:00, 14:00, 16:00
    const startTime = `${hour}:00`;
    const endTime = `${hour + 2}:00`;

    timetable.push({
      courseCode: course.code,
      courseTitle: course.title,
      teacherName: teacher.name,
      roomNumber: room.number,
      day,
      startTime,
      endTime,
      section: course.section || 'General',
      sessionType: course.sessionType || 'Theory',
    });
  });

  return {
    timetable,
    conflicts: [],
    suggestions: ['AI unavailable - using domain-based fallback planning'],
  };
};