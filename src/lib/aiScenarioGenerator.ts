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
    // Call backend API instead of Firebase
    const response = await fetch("/api/generate-scenario", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ 
        userRequest: userPrompt,
        detailed: true // Request detailed scenario with patient info
      }),
    });

    if (!response.ok) {
      const errorData = await response.json();
      console.error("Error from server:", errorData);
      return null;
    }

    const data = await response.json();
    const scenarioData = data.scenario;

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
