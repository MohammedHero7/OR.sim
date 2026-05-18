import { generativeModel } from './firebase';
import { CustomScenario, ScriptedEvent, PatientState } from '../types';
import { v4 as uuidv4 } from 'uuid';

interface AIScenarioRequest {
  title: string;
  description: string;
  difficulty: 'beginner' | 'intermediate' | 'advanced';
  category: 'airway' | 'cardiovascular' | 'metabolic' | 'neuro' | 'routine';
}

export async function generateScenarioWithAI(
  userPrompt: string,
  userId: string,
  groupId?: string
): Promise<CustomScenario | null> {
  try {
    const systemPrompt = `You are a medical anesthesia simulator expert. Generate a detailed anesthesia scenario based on user input.
You MUST respond with ONLY a valid JSON object, no markdown, no extra text. The JSON must be valid and parseable.

Return format (EXACTLY this structure, as pure JSON):
{
  "title": "Scenario Title",
  "description": "Detailed scenario description",
  "difficulty": "beginner|intermediate|advanced",
  "category": "airway|cardiovascular|metabolic|neuro|routine",
  "patientAge": 45,
  "patientName": "Patient Name",
  "patientWeight": 75,
  "patientHeight": 175,
  "patientAsa": 2,
  "procedure": "Type of surgery/procedure",
  "allergies": ["allergy1", "allergy2"],
  "initialStatePatch": {
    "spo2": 98,
    "hr": 75,
    "bpSys": 120,
    "bpDia": 80,
    "temp": 37.0,
    "etco2": 38,
    "fio2": 21
  },
  "scriptedEvents": [
    {"type": "medication", "atSeconds": 30, "medId": "propofol", "dose": 2, "speed": "fast"},
    {"type": "airway", "atSeconds": 60, "action": "intubate"},
    {"type": "timed_state_change", "atSeconds": 90, "label": "Anesthesia effect", "statePatch": {"hr": 65}}
  ],
  "hints": ["Hint 1", "Hint 2"]
}

User request: "${userPrompt}"`;

    const result = await generativeModel.generateContent(systemPrompt);
    const responseText = result.response.text().trim();

    // Try to parse the response as JSON
    let scenarioData;
    try {
      scenarioData = JSON.parse(responseText);
    } catch (parseError) {
      // Try to extract JSON from markdown code blocks
      const jsonMatch = responseText.match(/```(?:json)?\s*([\s\S]*?)```/);
      if (jsonMatch && jsonMatch[1]) {
        try {
          scenarioData = JSON.parse(jsonMatch[1].trim());
        } catch (blockParseError) {
          console.error('Failed to parse JSON from code block:', blockParseError);
          console.error('Raw response:', responseText);
          return null;
        }
      } else {
        console.error('Failed to parse AI response - no JSON found:', responseText);
        return null;
      }
    }

    // Validate required fields
    if (!scenarioData.title || !scenarioData.category || !scenarioData.difficulty) {
      console.error('Missing required fields in AI response:', scenarioData);
      return null;
    }

    // Map response to CustomScenario
    const customScenario: CustomScenario = {
      id: uuidv4(),
      name: scenarioData.title,
      category: scenarioData.category || 'routine',
      description: scenarioData.description || '',
      difficulty: scenarioData.difficulty || 'beginner',
      initialState: scenarioData.initialStatePatch as Partial<PatientState>,
      scriptedEvents: (scenarioData.scriptedEvents || []) as ScriptedEvent[],
      successCriteria: {
        type: 'vital_reaches',
        vital: 'hr',
        operator: '<',
        value: 100,
      },
      hints: scenarioData.hints || [],
      patientInfo: {
        name: scenarioData.patientName || 'Patient',
        age: scenarioData.patientAge || 45,
        weight: scenarioData.patientWeight || 75,
        height: scenarioData.patientHeight || 175,
        asa: scenarioData.patientAsa || 2,
        procedure: scenarioData.procedure || 'General Surgery',
        allergies: scenarioData.allergies || ['NKDA'],
      },
      createdBy: userId,
      groupId: groupId,
    };

    return customScenario;
  } catch (error) {
    console.error('Error generating scenario with AI:', error);
    return null;
  }
}
