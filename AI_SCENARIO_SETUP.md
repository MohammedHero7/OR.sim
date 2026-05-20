# AI Scenario Generator Setup Guide

## Overview
The AI Scenario Generator allows group owners to create custom medical anesthesia scenarios using Google's Gemini AI. This feature generates realistic scenarios with scripted events, medications, patient states, and triggers - all integrated into your timeline-based scenario builder.

## Setup Steps

### 1. Get a Gemini API Key
1. Go to [Google AI Studio](https://makersuite.google.com/app/apikey)
2. Click "Create API Key"
3. Select your project (or create a new one)
4. Copy the API key

### 2. Set Environment Variables
1. Open or create `.env` in the root of your project
2. Add your API key:
   ```
   VITE_GEMINI_API_KEY=your_api_key_here
   ```
3. Make sure other Firebase variables are also set (see `.env.example`)

### 3. Install Dependencies
```bash
npm install @google/generative-ai uuid
```

## How to Use

### As a Group Owner:
1. Go to **Groups & Cases** section
2. Open your group
3. Click the **"AI Generate"** button (with brain icon)
4. Describe the scenario you want in the chat:
   - Example: "Create a severe hypoxemia scenario for an obese patient with difficult airway"
   - Example: "Generate a cardiac arrest scenario requiring CPR and defibrillation"
5. The AI will generate a complete scenario with:
   - Patient demographics (age, weight, ASA score)
   - Initial vital signs
   - Scripted events (medications, airway actions, state changes)
   - Hints for students
   - Success criteria

### Scenario Limits:
- **5 scenarios per session** (refresh to generate more)
- Each scenario is automatically saved to your group
- Custom scenarios appear in the case builder with a **✨ Custom** badge

## What Gets Generated

The AI creates scenarios with these components:

```
CustomScenario {
  ✓ Title & Description
  ✓ Difficulty level (beginner/intermediate/advanced)
  ✓ Patient demographics
  ✓ Initial patient state (vitals)
  ✓ Scripted events (medications, airway, triggers)
  ✓ Hints for students
  ✓ Success criteria
}
```

## Using Generated Scenarios

1. **In your group**: Click "Add Case" → select your custom scenario from the dropdown
2. **In scenario selector**: Custom scenarios appear alongside built-in ones
3. **Run the scenario**: All scripted events and triggers execute automatically during simulation

## Architecture

```
firebase.ts
├── Initialize Gemini AI
└── Export generativeModel

aiScenarioGenerator.ts
├── generateScenarioWithAI(prompt) → CustomScenario
└── Maps AI response to your CustomScenario type

AIScenarioGenerator.tsx (Chat UI)
├── Chat interface for user prompts
├── Call generateScenarioWithAI on submit
├── Save to Firestore via saveCustomScenario
└── Rate limit to 5/session

GroupsView.tsx
└── Integrates AIScenarioGenerator modal
```

## Troubleshooting

**Q: Getting "API key not found" error**
- A: Make sure `.env` file has `VITE_GEMINI_API_KEY` set
- Check that the key is valid at https://makersuite.google.com/app/apikey

**Q: Scenarios not generating correctly**
- A: The AI response might not match expected format
- Try more specific prompts: "severe hypoxemia with bradycardia" instead of "hard case"

**Q: Can't see "AI Generate" button**
- A: Only group owners can use this feature
- Make sure you're logged in as the group owner

**Q: Scenarios save but don't appear**
- A: Refresh the page or close/reopen the group detail view
- Check Firestore rules allow writes to `groups/{groupId}/customScenarios`

## Security Notes

- API key is stored in environment variables and never exposed to the client
- Scenarios are saved per group with proper Firestore permission checks
- Student accounts cannot generate scenarios (owner-only feature)
- All generated content must pass your existing `isValidCase` validation

## Examples

### Scenario 1: Difficult Airway
```
"Create an anesthesia scenario with a 65-year-old male with Class III obesity, 
limited neck extension due to arthritis, and a history of sleep apnea. 
Patient presents for emergency appendectomy."
```

### Scenario 2: Malignant Hyperthermia
```
"Generate a scenario where a 35-year-old female develops signs of malignant 
hyperthermia during induction with succinylcholine and isoflurane."
```

### Scenario 3: Anaphylaxis
```
"Create a scenario for a patient with suspected penicillin allergy who develops 
anaphylaxis 5 minutes after induction with cefazolin."
```
