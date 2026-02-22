import { GoogleGenAI, Type, FunctionDeclaration } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || '' });

const insertAttendanceTool: FunctionDeclaration = {
  name: "insertAttendance",
  parameters: {
    type: Type.OBJECT,
    description: "Insert a new attendance record into the database.",
    properties: {
      studentId: { type: Type.STRING, description: "The student ID (e.g., S12345)" },
      fullName: { type: Type.STRING, description: "The student's full name" },
      courseCode: { type: Type.STRING, description: "The course code (e.g., DIT100, IPP221)" },
      sessionDate: { type: Type.STRING, description: "The date of the session in YYYY-MM-DD format" },
      isFlagged: { type: Type.INTEGER, description: "Whether the record is flagged (0 or 1)" },
      flagReason: { type: Type.STRING, description: "The reason for flagging, if any" }
    },
    required: ["studentId", "fullName", "courseCode", "sessionDate"]
  }
};

export async function processAdminPrompt(prompt: string, adminPassword: string) {
  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: prompt,
    config: {
      systemInstruction: "You are an AI assistant for Ejoe University Attendance System. You help admins insert attendance records from natural language. If the user provides details for an attendance record, call the insertAttendance tool. If details are missing, ask for them.",
      tools: [{ functionDeclarations: [insertAttendanceTool] }]
    }
  });

  const functionCalls = response.functionCalls;
  if (functionCalls) {
    const results = [];
    for (const call of functionCalls) {
      if (call.name === "insertAttendance") {
        const res = await fetch(`${process.env.APP_URL || ''}/api/admin/ai-insert`, {
          method: 'POST',
          headers: { 
            'Content-Type': 'application/json',
            'x-admin-password': adminPassword
          },
          body: JSON.stringify(call.args)
        });
        const data = await res.json();
        results.push({ call: call.args, status: data.success ? "Success" : "Error: " + data.error });
      }
    }
    return `Processed AI request: ${JSON.stringify(results)}`;
  }

  return response.text;
}
