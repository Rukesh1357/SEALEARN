// Novel archetypes are deliberately withheld from the GraphRAG seed so that
// during the live demo a subset of incoming incidents have no historical match,
// exercising the "no match found -> human troubleshoot -> learning agent" path.
// All scenarios are furniture-manufacturing/retail specific (Jack Furniture).
export const NOVEL_ARCHETYPES = [
  {
    id: 'novel-ar-room-planner-bug', category: 'customer_complaint', channels: ['Chat', 'Social Media'],
    titles: ['New AR room visualizer placed furniture at wrong scale', 'AR room-planner tool glitching for customer order {orderId}'],
    descriptions: ['A customer using the newly launched AR room-visualizer app to preview a {product} in their space reports the furniture rendered at the wrong scale, leading to a sizing mistake in their order.'],
    severity: 'medium', riskLevel: 'medium', impact: [100, 3000], weight: 2,
  },
  {
    id: 'novel-ai-fit-advisor-hallucination', category: 'customer_complaint', channels: ['Chat', 'Social Media'],
    titles: ['AI furniture-fit advisor gave incorrect dimension advice', 'Chatbot hallucinated warranty details, order {orderId}'],
    descriptions: ['Customer says the new AI shopping assistant confidently gave incorrect information about whether a {product} would fit through their doorway / stairwell, leading to a costly delivery return.'],
    severity: 'medium', riskLevel: 'high', impact: [150, 4000], weight: 2,
  },
  {
    id: 'novel-robotic-assembly-arm-fault', category: 'internal_failure', channels: ['Monitoring Tools', 'ServiceNow'],
    titles: ['New robotic assembly-line arm malfunction, plant {storeId}', 'Automated assembly cell fault halts pilot line, plant {storeId}'],
    descriptions: ['A robotic assembly arm in the newly piloted automated assembly cell at plant {storeId} faulted mid-cycle, halting the pilot production line for that cell.'],
    severity: 'high', riskLevel: 'medium', impact: [3000, 40000], weight: 2,
  },
  {
    id: 'novel-drone-warehouse-scan', category: 'internal_failure', channels: ['DevOps', 'Jira'],
    titles: ['New drone-based warehouse inventory scan reported false stock levels', 'Drone cycle-count pilot causing inventory discrepancies, DC {storeId}'],
    descriptions: ['The newly piloted drone-based inventory cycle-counting system at distribution center {storeId} is reporting stock levels that don\'t match physical counts, risking incorrect availability shown online.'],
    severity: 'medium', riskLevel: 'medium', impact: [500, 8000], weight: 2,
  },
  {
    id: 'novel-ai-dynamic-pricing-bug', category: 'internal_failure', channels: ['DevOps', 'Monitoring Tools'],
    titles: ['New AI dynamic-pricing engine set near-zero price on a furniture line', 'Genai pricing model anomaly on storefront'],
    descriptions: ['The recently launched AI-driven dynamic pricing engine briefly set incorrect (near-zero or negative) prices for a category of furniture items on the storefront.'],
    severity: 'critical', riskLevel: 'high', impact: [5000, 60000], weight: 1,
  },
  {
    id: 'novel-smart-furniture-connectivity', category: 'customer_complaint', channels: ['Customer Support', 'Email'],
    titles: ['New smart-desk / IoT recliner failed to connect to app', 'Connected furniture pilot device offline for customer'],
    descriptions: ['A customer who purchased a newly launched IoT-enabled smart desk or recliner reports the companion app cannot connect to the device, disabling its motorized/height-adjust features.'],
    severity: 'medium', riskLevel: 'medium', impact: [30, 500], weight: 2,
  },
  {
    id: 'novel-sustainable-sourcing-tracker', category: 'internal_failure', channels: ['SAP', 'ITSM'],
    titles: ['New sustainable-sourcing tracking module producing inconsistent data', 'FSC certification tracking integration mismatch, SAP module'],
    descriptions: ['The newly integrated sustainable-wood-sourcing (FSC certification) tracking module in SAP is producing inconsistent chain-of-custody data for lumber supply reporting.'],
    severity: 'low', riskLevel: 'medium', impact: [500, 8000], weight: 1,
  },
  {
    id: 'novel-biometric-timeclock-plant', category: 'internal_failure', channels: ['ITSM', 'ServiceNow'],
    titles: ['New biometric time-clock rejected enrolled factory workers', 'Plant floor biometric attendance pilot failing, plant {storeId}'],
    descriptions: ['The newly piloted biometric time-clock system at plant {storeId} is repeatedly failing to recognize enrolled factory workers, delaying shift starts and payroll accuracy.'],
    severity: 'medium', riskLevel: 'medium', impact: [200, 3000], weight: 2,
  },
  {
    id: 'novel-social-deepfake-brand', category: 'customer_complaint', channels: ['Social Media'],
    titles: ['Deepfake ad impersonating the company spreading online', 'Customers confused by fake AI-generated clearance-sale promotion'],
    descriptions: ['A deepfake/AI-generated advertisement falsely claiming to be from the company is circulating on social media, confusing customers about a fake clearance-sale promotion.'],
    severity: 'high', riskLevel: 'high', impact: [1000, 25000], weight: 1,
  },
  {
    id: 'novel-quantum-encryption-rollout', category: 'internal_failure', channels: ['Security Operations', 'DevOps'],
    titles: ['New post-quantum encryption rollout broke legacy plant-machine handshake', 'Security upgrade caused CNC controller TLS handshake failures'],
    descriptions: ['The pilot rollout of post-quantum-safe encryption on plant network infrastructure caused TLS handshake failures with older CNC machine controller firmware.'],
    severity: 'critical', riskLevel: 'high', impact: [3000, 45000], weight: 1,
  },
];
