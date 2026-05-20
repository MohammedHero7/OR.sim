// Regional anesthesia techniques attachable to a case.

export interface RegionalTechnique {
  id: string;
  name: string;
  category: 'neuraxial' | 'upper_limb' | 'lower_limb' | 'truncal' | 'head_neck';
  shortDescription: string;
  typicalAgent: string;
  duration: string;
}

export const REGIONAL_TECHNIQUES: RegionalTechnique[] = [
  // Neuraxial
  {
    id: 'spinal',
    name: 'Spinal (Subarachnoid) Block',
    category: 'neuraxial',
    shortDescription: 'Single shot of LA into CSF below L1 — dense lower-body block.',
    typicalAgent: 'Bupivacaine 0.5 % heavy 10–15 mg + fentanyl 15 mcg',
    duration: '90–180 min',
  },
  {
    id: 'epidural',
    name: 'Epidural',
    category: 'neuraxial',
    shortDescription: 'Catheter in epidural space for continuous segmental analgesia.',
    typicalAgent: 'Bupivacaine 0.0625–0.125 % + fentanyl infusion',
    duration: 'Continuous',
  },
  {
    id: 'cse',
    name: 'Combined Spinal–Epidural (CSE)',
    category: 'neuraxial',
    shortDescription: 'Spinal for fast onset + epidural catheter for prolongation.',
    typicalAgent: 'Bupivacaine + fentanyl spinal, then epidural catheter',
    duration: 'Continuous after spinal phase',
  },
  {
    id: 'caudal',
    name: 'Caudal Block',
    category: 'neuraxial',
    shortDescription: 'Sacral epidural via sacrococcygeal hiatus — paediatric mainstay.',
    typicalAgent: 'Bupivacaine 0.25 % 1 mL/kg',
    duration: '4–6 h',
  },

  // Upper limb
  {
    id: 'interscalene',
    name: 'Interscalene Block',
    category: 'upper_limb',
    shortDescription: 'Brachial plexus at roots/trunks — shoulder & proximal arm.',
    typicalAgent: 'Ropivacaine 0.5 % 15–20 mL',
    duration: '8–14 h',
  },
  {
    id: 'supraclavicular',
    name: 'Supraclavicular Block',
    category: 'upper_limb',
    shortDescription: 'Plexus at trunks/divisions — “spinal of the arm”.',
    typicalAgent: 'Ropivacaine 0.5 % 20–25 mL',
    duration: '8–12 h',
  },
  {
    id: 'infraclavicular',
    name: 'Infraclavicular Block',
    category: 'upper_limb',
    shortDescription: 'Plexus at cords — elbow, forearm, hand.',
    typicalAgent: 'Ropivacaine 0.5 % 20–30 mL',
    duration: '8–12 h',
  },
  {
    id: 'axillary',
    name: 'Axillary Block',
    category: 'upper_limb',
    shortDescription: 'Plexus at branches — forearm and hand.',
    typicalAgent: 'Ropivacaine 0.5 % 30–40 mL',
    duration: '6–10 h',
  },

  // Lower limb
  {
    id: 'femoral',
    name: 'Femoral Nerve Block',
    category: 'lower_limb',
    shortDescription: 'Anterior thigh, knee — TKA postop analgesia.',
    typicalAgent: 'Ropivacaine 0.5 % 15–20 mL',
    duration: '8–12 h',
  },
  {
    id: 'adductor_canal',
    name: 'Adductor Canal Block',
    category: 'lower_limb',
    shortDescription: 'Saphenous-only sensory block — preserves quadriceps strength.',
    typicalAgent: 'Ropivacaine 0.5 % 15 mL',
    duration: '8–14 h',
  },
  {
    id: 'sciatic',
    name: 'Sciatic Block (popliteal / subgluteal)',
    category: 'lower_limb',
    shortDescription: 'Foot, ankle, posterior leg — pairs with femoral / saphenous.',
    typicalAgent: 'Ropivacaine 0.5 % 20 mL',
    duration: '12–18 h',
  },
  {
    id: 'ankle',
    name: 'Ankle Block',
    category: 'lower_limb',
    shortDescription: 'Five-nerve foot block for forefoot surgery.',
    typicalAgent: 'Lidocaine 1 % + bupivacaine 0.5 % mix, 5 mL per nerve',
    duration: '6–10 h',
  },

  // Truncal / abdominal wall
  {
    id: 'tap',
    name: 'TAP Block (Transversus Abdominis Plane)',
    category: 'truncal',
    shortDescription: 'Lateral abdominal-wall analgesia — laparotomy/cesarean section.',
    typicalAgent: 'Ropivacaine 0.25 % 20 mL each side',
    duration: '8–14 h',
  },
  {
    id: 'rectus_sheath',
    name: 'Rectus Sheath Block',
    category: 'truncal',
    shortDescription: 'Midline laparotomy / umbilical hernia analgesia.',
    typicalAgent: 'Ropivacaine 0.25 % 15 mL each side',
    duration: '8–12 h',
  },
  {
    id: 'paravertebral',
    name: 'Paravertebral Block',
    category: 'truncal',
    shortDescription: 'Unilateral thoracic/abdominal analgesia — alternative to thoracic epidural.',
    typicalAgent: 'Ropivacaine 0.5 % 15–20 mL',
    duration: '12–18 h',
  },
  {
    id: 'esp',
    name: 'Erector Spinae Plane (ESP) Block',
    category: 'truncal',
    shortDescription: 'Fascial plane block from neck to pelvis — easy, safe alternative.',
    typicalAgent: 'Ropivacaine 0.5 % 20–30 mL',
    duration: '8–14 h',
  },

  // Head & neck
  {
    id: 'superficial_cervical',
    name: 'Superficial Cervical Plexus',
    category: 'head_neck',
    shortDescription: 'Carotid endarterectomy, neck superficial procedures.',
    typicalAgent: 'Ropivacaine 0.5 % 10–15 mL',
    duration: '6–10 h',
  },
  {
    id: 'retrobulbar',
    name: 'Retrobulbar Block',
    category: 'head_neck',
    shortDescription: 'Eye surgery — needle behind the globe within muscle cone.',
    typicalAgent: 'Lidocaine 2 % + bupivacaine 0.75 % 3–5 mL',
    duration: '90–180 min',
  },
];
