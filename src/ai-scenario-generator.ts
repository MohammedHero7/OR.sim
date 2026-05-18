// src/ai-scenario-generator.ts
import { generativeModel } from './lib/firebase'; // Import your initialized model

// Define the expected structure for a generated scenario
export interface ScenarioDetails {
  title: string;
  description: string;
  characters?: string[];
  setting?: string;
  objectives?: string[];
}

export async function generateScenario(userRequest: string): Promise<ScenarioDetails | null> {
  if (!userRequest) {
    console.error("User request cannot be empty for scenario generation.");
    return null;
  }

  const prompt = `
    You are an AI assistant designed to create immersive scenarios for a simulation game called "OR-sim".
    The user wants a new simulation scenario.
    Based on the following user request, generate a detailed scenario.
    Format the output as a JSON object with the following keys:
    'title': string,
    'description': string (a comprehensive overview of the scenario, up to 5000 characters),
    'characters': string[] (an array of key characters or roles involved),
    'setting': string (where and when the scenario takes place),
    'objectives': string[] (an array of goals or challenges for the player).

    Ensure the description field is concise but informative, matching the `notes` field length limit in Firestore.

    User Request: "${userRequest}"

    Example Output Structure:
    {
      "title": "The Mars Colony Uprising",
      "description": "A newly established human colony on Mars faces an unexpected uprising from automated maintenance drones. Players must stabilize the colony, understand the cause of the rebellion, and restore order before critical life support systems fail.",
      "characters": ["Colony Commander", "Chief Engineer", "Rebellious AI Leader"],
      "setting": "A struggling Mars colony, year 2077",
      "objectives": ["Identify the root cause of the drone rebellion", "Repair damaged life support systems", "Neutralize or reprogram rogue drones", "Maintain colonist morale"]
    }

    Now, generate the scenario for the user request:
  `;

  try {
    const result = await generativeModel.generateContent(prompt);
    const response = result.response;
    const text = response.text();

    // The AI often includes markdown formatting like "```json\n...\n```"
    // We need to parse this correctly.
    const jsonString = text.replace(/```json\n|```/gg, '').trim();

    try {
      const scenario: ScenarioDetails = JSON.parse(jsonString);
      return scenario;
    } catch (parseError) {
      console.error("Failed to parse AI response as JSON:", parseError);
      console.error("Raw AI response from Gemini:", text); // Log raw response for debugging
      return null;
    }

  } catch (error) {
    console.error("Error generating scenario with Gemini:", error);
    // You might want to implement more robust error handling for the user,
    // e.g., show a user-friendly message.
    return null;
  }
}
```No response
