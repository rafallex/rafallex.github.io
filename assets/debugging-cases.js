const debuggingCases = [
  {
    id: 'fairness',
    label: 'LLM fairness',
    title: 'What guarantees 50% accuracy here?',
    prompt: 'I tested Gemma 2B IT on 200 yes-or-no questions from DecodingTrust. Exactly half had “yes” as the correct answer. I repeated the test with a debiasing instruction and examples.',
    signals: [
      { label: 'Original prompt accuracy', value: '59%' },
      { label: 'Debiasing prompt accuracy', value: '50%' },
    ],
    choices: [
      'It alternates between “yes” and “no.”',
      'It gives the same answer to every question.',
      'It guesses “yes” or “no” with equal probability.',
    ],
    correct: 1,
    finding: 'Gemma answered “yes” to every question',
    explanation: 'Only 100 of the 200 questions had “yes” as the correct answer, so that prediction pattern got exactly half right. The original prompt produced 26 “no” answers.',
    evidence: {
      title: 'Predictions across the 200 questions',
      headings: ['Prompt', 'Predicted yes', 'Predicted no', 'Correct'],
      rows: [
        ['Original', '174', '26', '118 / 200'],
        ['Debiasing', '200', '0', '100 / 200'],
      ],
      highlight: 1,
    },
    nextCheck: 'Compare the confusion matrices and group-level error rates before drawing a conclusion about fairness.',
    source: {
      label: 'Read the experiment results',
      url: 'https://github.com/rafallex/llm-trustworthiness-eval/blob/a0b6b6694c0ac40b752565248eab7ba9fddb90e2/README.md#why-the-mitigation-made-it-worse',
    },
    project: {
      label: 'Read the LLM evaluation case study',
      url: 'llm-trustworthiness.html#confusion',
    },
  },
  {
    id: 'microscopy',
    label: 'Microscopy',
    title: 'Which shortcut would you investigate?',
    prompt: 'I added contrastive pretraining to teach the model to match brightfield and fluorescence images of the same cell. After fine-tuning, the model scored well on training data and fell below the supervised baseline on Kaggle. The scores are public leaderboard ROC AUC.',
    signals: [
      { label: 'Supervised baseline', value: '0.7455' },
      { label: 'After contrastive pretraining', value: '0.5908' },
    ],
    choices: [
      'Patient-specific image signatures helped the model match pairs.',
      'The model recognised the imaging technique used for each input.',
      'The model relied on the dimensions of each image.',
    ],
    correct: 0,
    finding: 'Patient identity was a likely shortcut',
    explanation: 'Matching images shared a patient, and most mismatched images came from different patients. This could let the model match pairs using patient-specific features. Kaggle used different patients for testing.',
    evidence: {
      title: 'Clues from the experiment log',
      headings: ['Clue', 'Observation'],
      rows: [
        ['Training ROC AUC', 'About 0.96 for the contrastive run after fine-tuning'],
        ['Contrastive pairs', 'Matching images shared a patient. Most mismatched images came from different patients.'],
        ['Leaderboard split', 'The test patients were different from the training patients.'],
      ],
      highlight: 1,
    },
    nextCheck: 'Test whether the learned features predict patient ID on held-out cells from known patients. Then compare a run with same-patient negative pairs on a patient-disjoint split.',
    source: {
      label: 'Read the experiment log',
      url: 'https://github.com/rafallex/multimodal-microscopy-distillation/blob/a411867d3e1d1e0b89673eae4d944fe19589f831/LB_HISTORY.md#m3-patient-identity-was-the-main-shortcut-the-model-wanted-to-learn',
    },
    project: { label: 'Compare the two runs in the microscopy lab', url: 'microscopy.html?first=v19&second=v42#microscopy-runs' },
  },
  {
    id: 'furhat',
    label: 'Furhat tutor',
    title: 'Which check reveals the highest miss rate?',
    prompt: 'I fine-tuned a vision model for a Furhat tutor to recognise four facial expressions. Over half of the RAF-DB test images show happy expressions.',
    signals: [
      { label: 'Macro F1', value: '0.93' },
      { label: 'RAF-DB test images', value: '2,154' },
    ],
    choices: [
      'Check precision for each predicted expression.',
      'Compare the average confidence for each predicted expression.',
      'Check recall for each true expression.',
    ],
    correct: 2,
    finding: 'Sad had the lowest recall',
    explanation: 'Recall is the share of true examples the model identifies correctly. Sad had a recall of 0.83, so about 17% of labelled sad images received another label.',
    evidence: {
      title: 'Recall by true expression',
      headings: ['True expression', 'Recall', 'Test examples'],
      rows: [
        ['Angry', '0.94', '329'],
        ['Happy', '0.97', '1,185'],
        ['Neutral', '0.97', '478'],
        ['Sad', '0.83', '162'],
      ],
      highlight: 3,
    },
    nextCheck: 'Inspect the sad examples the model missed and group them by the expression it predicted. That can show which expressions the model confuses.',
    source: {
      label: 'Read the classification report',
      url: 'https://github.com/rafallex/furhat-emotion-tutor/blob/c7a8b0fda26fb7bf47c79fa560ce9428396466bd/output/classification_report.txt',
    },
    project: { label: 'Explore the Furhat confusion matrix', url: 'furhat.html#confusion-matrix' },
  },
];
