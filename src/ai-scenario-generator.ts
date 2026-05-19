// src/ai-scenario-generator.ts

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

  try {
    // Call the backend endpoint instead of Firebase
    const response = await fetch("/api/generate-scenario", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ userRequest }),
    });

    if (!response.ok) {
      const errorData = await response.json();
      console.error("Error from server:", errorData);
      return null;
    }

    const data = await response.json();
    return data.scenario as ScenarioDetails;
  } catch (error) {
    console.error("Error generating scenario:", error);
    return null;
  }
}
```No response
