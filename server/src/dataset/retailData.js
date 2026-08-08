import { RETAIL_BRANDS, CITIES } from '../config.js';

export const FIRST_NAMES = ['Alex', 'Jordan', 'Taylor', 'Morgan', 'Priya', 'Wei', 'Fatima', 'Liam', 'Sofia', 'Noah', 'Aisha', 'Carlos', 'Emma', 'Raj', 'Mia', 'Lucas', 'Anya', 'Omar', 'Grace', 'Ken'];
export const LAST_NAMES = ['Smith', 'Johnson', 'Patel', 'Garcia', 'Chen', 'Muller', 'Khan', 'Rossi', 'Nguyen', 'Silva', 'Kumar', 'Andersson', 'Dubois', 'Kim', 'Brown'];
export const FURNITURE_PRODUCTS = ['Harlow 3-Seater Sofa', 'Oakwood Dining Table', 'Wardrobe Elite 4-Door', 'Milo Coffee Table', 'Aurora Bed Frame (Queen)', 'Nova Bookshelf', 'Reclining Armchair Deluxe', 'ProDesk Home Office Set', 'Cloud9 Memory Foam Mattress', 'Patio Lounge Set (5-piece)', 'Nursery Crib & Dresser Set', 'Bar Stool Set of 4'];

export function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}
export function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}
export function randFloat(min, max, dp = 2) {
  return Number((Math.random() * (max - min) + min).toFixed(dp));
}
export function randomPerson() {
  return `${pick(FIRST_NAMES)} ${pick(LAST_NAMES)}`;
}
export function randomOrderId() {
  return `ORD-${randInt(100000, 999999)}`;
}
export function randomTicketId(prefix) {
  return `${prefix}-${randInt(10000, 99999)}`;
}
export function randomStoreId() {
  return `LOC-${randInt(100, 899)}`;
}
export function fill(template, ctx) {
  return template.replace(/\{(\w+)\}/g, (_, k) => (ctx[k] !== undefined ? ctx[k] : `{${k}}`));
}

// ---------------- Archetypes ----------------
// Each archetype represents a recurring pattern of failure/complaint for a single
// furniture manufacturer & retailer (Jack Furniture) — showrooms, delivery
// network, manufacturing plants and distribution centers.
// weight => relative likelihood of sampling (drives recurrence realism)

export const CUSTOMER_ARCHETYPES = [
  {
    id: 'cc-late-delivery', category: 'customer_complaint', channels: ['Customer Support', 'Email'],
    titles: ['Late delivery for order {orderId} ({product})', 'Order {orderId} still not delivered - {product}'],
    descriptions: ['Customer reports order {orderId} for a {product} has not arrived; original delivery estimate was missed by {days} days. Large-item delivery requires a scheduled two-person crew, and the customer is requesting an update and compensation.'],
    rootCause: 'Last-mile white-glove delivery fleet capacity shortage during peak demand caused delivery SLA breaches across regional hubs.',
    fix: 'Re-routed shipment through a partner delivery carrier, issued a proactive delivery credit, and expedited the rescheduled delivery slot.',
    sop: 'SOP-LOG-014: Escalate any large-item order >2 days past ETA to the logistics partner desk within 4 business hours; auto-issue loyalty credit if breach confirmed.',
    prevention: 'Add real-time carrier-capacity monitoring with automatic rerouting triggers before an SLA breach.',
    severity: 'medium', riskLevel: 'low', impact: [80, 600], weight: 9, requiresApproval: false, approvalTeam: null, resolutionMinutes: [60, 480],
  },
  {
    id: 'cc-damaged-item', category: 'customer_complaint', channels: ['Customer Support', 'Chat', 'Email'],
    titles: ['{product} arrived damaged - order {orderId}', 'Damaged furniture received from showroom {storeId}'],
    descriptions: ['Customer received a {product} with visible transit damage (scratches, dents, or torn upholstery) from order {orderId}. Packaging showed signs of mishandling during transit. Customer wants a replacement or refund.'],
    rootCause: 'Insufficient corner/edge protective packaging for large case-goods combined with rough handling during cross-dock transfer.',
    fix: 'Issued immediate replacement, flagged the SKU for reinforced corner packaging, and notified the plant packaging-quality team.',
    sop: 'SOP-QA-022: Case-goods and upholstered SKUs require reinforced corner packaging; any damage report triggers a packaging audit if 3+ reports occur in 30 days.',
    prevention: 'Mandate reinforced-packaging validation at the plant QA gate for all fragile/case-good SKUs.',
    severity: 'medium', riskLevel: 'low', impact: [50, 900], weight: 8, requiresApproval: false, approvalTeam: null, resolutionMinutes: [120, 1440],
  },
  {
    id: 'cc-wrong-item', category: 'customer_complaint', channels: ['Chat', 'Customer Support'],
    titles: ['Wrong item/finish shipped for order {orderId}', 'Received incorrect furniture piece, order {orderId}'],
    descriptions: ['Customer ordered a {product} in a specific finish/fabric but received a different item or the wrong finish entirely. Warehouse pick error suspected at the distribution center.'],
    rootCause: 'Barcode mis-scan at the pick-and-pack station due to visually similar SKU packaging for different finish variants stored in adjacent bins.',
    fix: 'Corrected shipment scheduled for priority delivery, incorrect item pickup arranged, bin relocation requested at the distribution center.',
    sop: 'SOP-WH-009: Finish/fabric variants of the same SKU must maintain a minimum 1-bin buffer with distinct color-coded labels; mis-pick triggers a bin re-audit.',
    prevention: 'Add barcode-verification scanning at pick-and-pack to block mis-picks before shipment.',
    severity: 'medium', riskLevel: 'medium', impact: [60, 700], weight: 6, requiresApproval: false, approvalTeam: null, resolutionMinutes: [180, 1440],
  },
  {
    id: 'cc-refund-delay', category: 'customer_complaint', channels: ['Email', 'Customer Support', 'CRM'],
    titles: ['Refund not received for returned {product}', 'Refund delayed beyond policy window'],
    descriptions: ['Customer returned a {product} {days} days ago and a refund of ${amount} has not posted to their account despite the policy stating 7-10 business days for large-item returns.'],
    rootCause: 'Batch refund job in the payment gateway failed silently for a subset of large-item return transactions due to a freight-credit reconciliation edge case.',
    fix: 'Manually reprocessed the stuck refund batch, issued a goodwill credit for the delay, and added monitoring on the refund batch job.',
    sop: 'SOP-FIN-031: Refund batch job failures must alert Finance Ops within 15 minutes; manual reconciliation required daily for large-item returns.',
    prevention: 'Add automated monitoring and alerting on the refund batch job so failures are caught within minutes, not days.',
    severity: 'high', riskLevel: 'medium', impact: [60, 1200], weight: 8, requiresApproval: true, approvalTeam: 'Finance', resolutionMinutes: [240, 1440],
  },
  {
    id: 'cc-missing-hardware', category: 'customer_complaint', channels: ['Customer Support', 'Chat'],
    titles: ['Missing assembly hardware for {product}', 'Incomplete parts box, order {orderId}'],
    descriptions: ['Customer opened the flat-pack box for a {product} and found missing screws, dowels, or brackets needed for assembly, blocking them from completing setup.'],
    rootCause: 'Component kitting station at the plant under-filled hardware bags for a batch run due to a miscalibrated parts counter.',
    fix: 'Shipped a replacement hardware kit via express mail same-day, recalibrated the kitting station counter, and added a post-kitting weight-check step.',
    sop: 'SOP-MFG-006: Hardware kitting stations require a weight-check validation per batch; any customer-reported shortage triggers a batch hold and re-inspection.',
    prevention: 'Add automated weight-check validation on every hardware kitting batch before it leaves the plant.',
    severity: 'low', riskLevel: 'low', impact: [15, 150], weight: 9, requiresApproval: false, approvalTeam: null, resolutionMinutes: [60, 720],
  },
  {
    id: 'cc-assembly-instructions', category: 'customer_complaint', channels: ['Chat', 'Social Media', 'Customer Support'],
    titles: ['Assembly instructions unclear/incorrect for {product}', 'Wrong assembly manual included with {product}'],
    descriptions: ['Customer reports the printed assembly instructions for a {product} are unclear, missing steps, or belong to a different product variant entirely, making self-assembly very difficult.'],
    rootCause: 'A print-run update to the assembly manual was not synchronized with a recent hardware design revision for that SKU.',
    fix: 'Published a corrected digital assembly guide and video, emailed it to the affected customer, and offered a complimentary professional assembly visit.',
    sop: 'SOP-DOC-004: Assembly manual revisions must be version-locked to the SKU hardware revision before a print run is approved.',
    prevention: 'Version-lock assembly manuals to hardware revisions with an automated build-gate check.',
    severity: 'medium', riskLevel: 'low', impact: [20, 250], weight: 6, requiresApproval: false, approvalTeam: null, resolutionMinutes: [30, 360],
  },
  {
    id: 'cc-assembly-service', category: 'customer_complaint', channels: ['Customer Support', 'Email'],
    titles: ['Professional assembly service complaint - order {orderId}', 'Assembly crew no-show for {product} delivery'],
    descriptions: ['Customer paid for professional in-home assembly of a {product} but the assembly crew arrived late, was unprofessional, or did not show up at all for the scheduled appointment.'],
    rootCause: 'Third-party assembly partner had a scheduling system outage that dropped a batch of confirmed appointments without notifying dispatch.',
    fix: 'Rebooked a priority assembly slot at no charge, issued a service credit, and escalated the outage with the assembly partner\'s account manager.',
    sop: 'SOP-SVC-008: Assembly partner no-shows must be rebooked within 48 hours with a service credit automatically applied.',
    prevention: 'Add automated health-check monitoring on the assembly partner\'s scheduling system with real-time alerting.',
    severity: 'medium', riskLevel: 'medium', impact: [40, 400], weight: 5, requiresApproval: false, approvalTeam: null, resolutionMinutes: [360, 2880],
  },
  {
    id: 'cc-warranty-claim', category: 'customer_complaint', channels: ['Customer Support', 'Email', 'CRM'],
    titles: ['Warranty claim denied or delayed - {product}', 'Frame/mechanism failure on {product} under warranty'],
    descriptions: ['Customer\'s {product} developed a structural issue (frame crack, reclining mechanism failure, or drawer glide breakage) within the warranty period, but the claim was denied or has been pending for an extended period.'],
    rootCause: 'Warranty claims queue backlog caused by a temporary staffing gap in the claims-review team, combined with inconsistent claim-approval criteria between reviewers.',
    fix: 'Approved and expedited the warranty repair/replacement, retrained reviewers on standardized approval criteria, and cleared the backlog with temporary staffing.',
    sop: 'SOP-WAR-002: Warranty claims must be triaged within 3 business days using the standardized defect-category checklist.',
    prevention: 'Standardize warranty approval criteria and staff the claims queue to a defined SLA to prevent backlog buildup.',
    severity: 'high', riskLevel: 'medium', impact: [100, 2500], weight: 6, requiresApproval: true, approvalTeam: 'Warranty & Finance', resolutionMinutes: [720, 4320],
  },
  {
    id: 'cc-custom-order-mismatch', category: 'customer_complaint', channels: ['Email', 'Customer Support'],
    titles: ['Custom fabric/finish order mismatch - order {orderId}', 'Custom {product} arrived in wrong configuration'],
    descriptions: ['Customer placed a custom order for a {product} with a specific fabric, wood finish, or configuration, but the delivered item does not match what was ordered and confirmed.'],
    rootCause: 'Custom-order configuration data was truncated when passed from the e-commerce configurator to the plant\'s production-order system, defaulting to a standard finish.',
    fix: 'Rebuilt the correct custom order with priority production slotting, fixed the configurator-to-production data mapping, and added a customer confirmation checkpoint before production release.',
    sop: 'SOP-PROD-011: Custom configuration data must be confirmed via a customer-facing order summary before entering production; mismatches trigger an immediate production-system audit.',
    prevention: 'Add a mandatory customer confirmation checkpoint before custom orders enter production.',
    severity: 'high', riskLevel: 'high', impact: [150, 3000], weight: 4, requiresApproval: true, approvalTeam: 'Production Planning', resolutionMinutes: [1440, 7200],
  },
  {
    id: 'cc-mattress-return', category: 'customer_complaint', channels: ['Customer Support', 'Chat'],
    titles: ['Mattress return rejected against trial policy', 'Sleep-trial return denied for order {orderId}'],
    descriptions: ['Customer attempted to return a mattress within the advertised sleep-trial window but was denied by showroom staff or customer support, citing an incorrect trial-period interpretation.'],
    rootCause: 'Showroom associate referenced an outdated printed policy sheet not yet updated after the sleep-trial policy was extended from 90 to 120 days.',
    fix: 'Processed the return per current policy, distributed the updated policy reference to all showrooms, and added a live policy lookup to the POS system.',
    sop: 'SOP-RET-007: Return/trial policy reference must be pulled live from the POS system, not static printed sheets.',
    prevention: 'Push live policy data to all POS/staff terminals so printed policy sheets can never go stale.',
    severity: 'medium', riskLevel: 'low', impact: [30, 500], weight: 5, requiresApproval: false, approvalTeam: null, resolutionMinutes: [60, 720],
  },
  {
    id: 'cc-website-price-mismatch', category: 'customer_complaint', channels: ['Email', 'Chat'],
    titles: ['Price mismatch between website and checkout - {product}', 'Charged different price than advertised, order {orderId}'],
    descriptions: ['Customer noticed the price charged at checkout for order {orderId} ({product}) differed from the price displayed on the product page.'],
    rootCause: 'Promotional pricing cache was not invalidated after a seasonal sale ended, causing a stale price to display on the product page.',
    fix: 'Honored the advertised price, refunded the price difference to the customer, and fixed the cache invalidation trigger on promo expiry.',
    sop: 'SOP-ECOM-012: Promotional price caches must auto-invalidate at campaign end; any price mismatch auto-honors the lower advertised price.',
    prevention: 'Automate promotional-price cache invalidation tied directly to campaign end dates.',
    severity: 'medium', riskLevel: 'medium', impact: [10, 300], weight: 5, requiresApproval: false, approvalTeam: null, resolutionMinutes: [30, 240],
  },
  {
    id: 'cc-social-viral-complaint', category: 'customer_complaint', channels: ['Social Media'],
    titles: ['Viral complaint thread about delivery/damage experience', 'Trending negative post regarding order {orderId}'],
    descriptions: ['A customer post about a poor delivery or damage experience with order {orderId} is gaining traction on social media, risking broader brand reputation impact.'],
    rootCause: 'Underlying service failure (delivery, damage, or refund) was not resolved quickly enough before the customer escalated publicly.',
    fix: 'Social care team engaged the customer directly, issued a resolution and goodwill gesture, and monitored the sentiment trend.',
    sop: 'SOP-SOC-002: Posts exceeding the engagement threshold require a social care response within 1 hour and escalation to the brand risk team.',
    prevention: 'Lower the social-listening escalation threshold so service failures are resolved before they go viral.',
    severity: 'high', riskLevel: 'high', impact: [500, 15000], weight: 3, requiresApproval: true, approvalTeam: 'Brand & PR', resolutionMinutes: [60, 480],
  },
  {
    id: 'cc-showroom-staff', category: 'customer_complaint', channels: ['Social Media', 'Customer Support'],
    titles: ['Poor customer experience at showroom {storeId}', 'Unhelpful staff behavior reported - showroom {city}'],
    descriptions: ['Customer publicly complained about unprofessional or unhelpful staff behavior during an in-showroom visit in {city}, particularly around financing or delivery scheduling questions.'],
    rootCause: 'Showroom associate under-trained on the financing and delivery-scheduling workflow during a high-traffic weekend period; staffing levels below the recommended threshold.',
    fix: 'Showroom manager followed up with the customer, scheduled an associate coaching session, and initiated a staffing-level review.',
    sop: 'SOP-HR-027: Customer complaints regarding staff conduct require manager response within 24h and a coaching log entry.',
    prevention: 'Expand associate training on financing/scheduling workflows and align staffing to peak-traffic patterns.',
    severity: 'medium', riskLevel: 'medium', impact: [0, 250], weight: 5, requiresApproval: false, approvalTeam: null, resolutionMinutes: [240, 1440],
  },
  {
    id: 'cc-out-of-stock', category: 'customer_complaint', channels: ['Chat', 'Social Media', 'Customer Support'],
    titles: ['Advertised {product} out of stock at showroom', 'Showroom availability incorrect on website'],
    descriptions: ['Customer traveled to showroom {storeId} in {city} for a {product} shown as "in stock" online, but it was unavailable as a floor model or for immediate pickup.'],
    rootCause: 'Showroom-level inventory feed to the e-commerce platform lagged by several hours due to a POS-to-cloud sync delay.',
    fix: 'Reduced the inventory sync interval, offered a priority production slot with delivery credit, and corrected the local stock count.',
    sop: 'SOP-INV-003: Showroom inventory-to-web sync must run at least every 15 minutes; discrepancy >5% triggers an alert.',
    prevention: 'Increase inventory sync frequency between showroom POS and the e-commerce platform.',
    severity: 'low', riskLevel: 'low', impact: [10, 200], weight: 7, requiresApproval: false, approvalTeam: null, resolutionMinutes: [60, 720],
  },
  {
    id: 'cc-financing-billing', category: 'customer_complaint', channels: ['Customer Support', 'Email', 'CRM'],
    titles: ['Financing plan billing error - order {orderId}', 'Installment plan overcharge for {product}'],
    descriptions: ['Customer enrolled in a furniture financing/installment plan for a {product} was charged an incorrect amount of ${amount}, inconsistent with the agreed payment schedule.'],
    rootCause: 'Financing partner\'s billing system double-applied an interest recalculation during a mid-cycle promotional rate change.',
    fix: 'Reversed the overcharge, corrected the payment schedule with the financing partner, and confirmed the correct amount with the customer in writing.',
    sop: 'SOP-FIN-018: Financing rate changes require a reconciliation pass against all active plans before the billing cycle runs.',
    prevention: 'Add an automated reconciliation pass against all active financing plans before every billing cycle.',
    severity: 'medium', riskLevel: 'medium', impact: [30, 600], weight: 4, requiresApproval: true, approvalTeam: 'Finance', resolutionMinutes: [240, 1440],
  },
  {
    id: 'cc-loyalty-points', category: 'customer_complaint', channels: ['Email', 'CRM', 'Customer Support'],
    titles: ['Loyalty points missing after purchase', 'Reward points not credited, {product} purchase'],
    descriptions: ['Customer did not receive expected loyalty/reward points after a qualifying {product} purchase. Membership tier benefits also appear incorrect.'],
    rootCause: 'Loyalty engine nightly sync job skipped a batch of transactions due to a schema mismatch after a CRM update.',
    fix: 'Backfilled the missing point credits for affected members, corrected the schema mapping, and added a data-quality check to the nightly job.',
    sop: 'SOP-CRM-011: Loyalty sync failures affecting >0.5% of a batch must trigger automatic backfill and customer notification.',
    prevention: 'Add data-quality validation to the loyalty sync job so schema mismatches fail loudly instead of silently skipping records.',
    severity: 'low', riskLevel: 'low', impact: [20, 300], weight: 6, requiresApproval: false, approvalTeam: null, resolutionMinutes: [30, 240],
  },
  {
    id: 'cc-login-password-issue', category: 'customer_complaint', channels: ['Customer Support', 'Chat'],
    titles: ['Customer unable to log in to account', 'Password reset not working on website/app'],
    descriptions: ['Customer reports they cannot log in to their online account or the mobile app; password-reset emails are not arriving or the reset link fails, blocking them from checking orders or loyalty status.'],
    rootCause: 'Authentication requests failed because the backing Active Directory / SSO identity service was unreachable, so password validation and reset emails could not be processed.',
    fix: 'Restored login once the identity service came back online; proactively notified affected customers and re-sent password-reset emails.',
    sop: 'SOP-SEC-020: Customer-facing login failures should be checked against the current Security Operations incident queue before individual account troubleshooting — a spike often traces back to an identity-service outage, not the account itself.',
    prevention: 'Add a status banner that automatically surfaces active identity-service outages to the login/support team.',
    severity: 'medium', riskLevel: 'medium', impact: [20, 400], weight: 5, requiresApproval: false, approvalTeam: null, resolutionMinutes: [15, 120],
  },
];

export const INTERNAL_ARCHETYPES = [
  {
    id: 'if-ad-server-down', category: 'internal_failure', channels: ['ServiceNow', 'Security Operations'],
    titles: ['Active Directory server down / rebooted', 'SSO / identity service outage, AD server {storeId}'],
    descriptions: ['The Active Directory / SSO authentication server unexpectedly went down or was rebooted, blocking employee and customer login/authentication across every dependent system.'],
    rootCause: 'An unplanned reboot of the primary Active Directory server (triggered by an unscheduled patch) took the identity service offline until failover engaged.',
    fix: 'Failed over to the secondary AD server, restarted authentication services, and confirmed identity sync across dependent systems before closing.',
    sop: 'SOP-SEC-021: AD server reboots/patches must be pre-scheduled with notice, and secondary failover verified healthy before the primary is touched.',
    prevention: 'Require pre-scheduled maintenance windows with verified secondary failover before any AD server patch or reboot.',
    severity: 'critical', riskLevel: 'high', impact: [3000, 40000], weight: 3, requiresApproval: true, approvalTeam: 'Security Operations', resolutionMinutes: [15, 90],
  },
  {
    id: 'if-cnc-machine-fault', category: 'internal_failure', channels: ['ServiceNow', 'ITSM'],
    titles: ['CNC cutting machine malfunction at manufacturing plant {storeId}', 'Production line halt - CNC fault, plant {storeId}'],
    descriptions: ['A CNC panel-cutting machine at manufacturing plant {storeId} in {city} faulted mid-run, halting the production line and delaying downstream assembly and dispatch.'],
    rootCause: 'A firmware update pushed overnight to the CNC controller introduced a calibration drift that was not caught by the pre-shift check.',
    fix: 'Rolled back the CNC controller firmware, recalibrated the cutting head, and resumed the production line; downstream schedule was re-sequenced.',
    sop: 'SOP-MFG-002: CNC firmware updates require a staged rollout with a mandatory calibration check before the first production run; line-down incidents are Sev-1 auto-page.',
    prevention: 'Require a mandatory post-update calibration check before the first production run on any CNC controller.',
    severity: 'high', riskLevel: 'high', impact: [2000, 40000], weight: 7, requiresApproval: false, approvalTeam: null, resolutionMinutes: [60, 480],
  },
  {
    id: 'if-fabric-supplier-defect', category: 'internal_failure', channels: ['SAP', 'ServiceNow'],
    titles: ['Upholstery fabric defect from supplier halts production', 'Raw material quality failure, plant {storeId}'],
    descriptions: ['Incoming upholstery fabric from a key supplier failed quality inspection at plant {storeId}, halting upholstered-furniture production runs until an alternate lot is sourced.'],
    rootCause: 'Supplier shipped a fabric lot with an inconsistent weave density that passed the supplier\'s own QC but failed Jack\'s incoming-inspection tolerance.',
    fix: 'Quarantined the defective lot, sourced an alternate approved lot to resume production, and issued a supplier corrective-action request.',
    sop: 'SOP-SUP-004: Incoming material lots must pass automated tolerance-check inspection before release to the production floor; failures trigger supplier CAR within 24h.',
    prevention: 'Tighten incoming-material tolerance checks and require supplier corrective-action sign-off before re-supply.',
    severity: 'high', riskLevel: 'high', impact: [3000, 45000], weight: 6, requiresApproval: true, approvalTeam: 'Procurement', resolutionMinutes: [720, 4320],
  },
  {
    id: 'if-wood-inventory-shortage', category: 'internal_failure', channels: ['SAP', 'ServiceNow'],
    titles: ['Wood raw-material inventory shortage, plant {storeId}', 'Stock discrepancy after SAP batch job failure'],
    descriptions: ['Nightly SAP inventory reconciliation batch job failed for plant/DC {storeId}, causing raw-material (lumber/panel) stock count discrepancies and a near-miss production shortage.'],
    rootCause: 'SAP batch job exceeded its memory allocation during peak seasonal data volume, causing the job to terminate mid-run.',
    fix: 'Reran the batch job with increased memory allocation, reconciled affected stock records, and added a job-failure monitoring alert.',
    sop: 'SOP-SAP-008: Inventory batch jobs must alert Ops on failure within 5 minutes; auto-retry with escalation after 2 failures.',
    prevention: 'Add memory/capacity headroom monitoring on the SAP batch job ahead of seasonal peak volume.',
    severity: 'high', riskLevel: 'high', impact: [2000, 35000], weight: 6, requiresApproval: false, approvalTeam: null, resolutionMinutes: [60, 360],
  },
  {
    id: 'if-payment-gateway-timeout', category: 'internal_failure', channels: ['Monitoring Tools', 'DevOps'],
    titles: ['Payment gateway timeouts detected across checkout', 'Elevated payment failure rate, e-commerce checkout'],
    descriptions: ['Monitoring detected elevated timeout/error rates from the third-party payment gateway integration used at checkout, blocking furniture orders and financing sign-ups.'],
    rootCause: 'Payment gateway provider experienced regional latency degradation; connection pool exhaustion on our side compounded the issue.',
    fix: 'Failed over to the secondary payment provider, increased connection pool limits, and opened a vendor incident ticket.',
    sop: 'SOP-DEVOPS-014: Payment error rate >2% for 5 minutes triggers automatic failover to the secondary gateway.',
    prevention: 'Pre-provision secondary gateway capacity and lower the automatic-failover trigger threshold.',
    severity: 'critical', riskLevel: 'high', impact: [5000, 80000], weight: 5, requiresApproval: false, approvalTeam: null, resolutionMinutes: [5, 60],
  },
  {
    id: 'if-warehouse-forklift', category: 'internal_failure', channels: ['Jira', 'DevOps', 'ITSM'],
    titles: ['Warehouse forklift/conveyor breakdown delays dispatch, DC {storeId}', 'Material handling equipment fault, distribution center {storeId}'],
    descriptions: ['A forklift or conveyor system failure at distribution center {storeId} is delaying outbound dispatch of large furniture pallets, backing up the loading dock.'],
    rootCause: 'Scheduled preventive maintenance on the conveyor drive motor was deferred due to a maintenance-vendor scheduling conflict, leading to a bearing failure.',
    fix: 'Dispatched an emergency repair technician, temporarily rerouted pallets through a secondary dock, and rescheduled the deferred maintenance.',
    sop: 'SOP-WH-015: Preventive maintenance deferrals beyond 7 days require Ops-director sign-off and a documented risk assessment.',
    prevention: 'Enforce preventive-maintenance SLAs with no deferrals beyond 7 days without director sign-off.',
    severity: 'high', riskLevel: 'medium', impact: [1500, 22000], weight: 5, requiresApproval: false, approvalTeam: null, resolutionMinutes: [60, 480],
  },
  {
    id: 'if-delivery-fleet-gps', category: 'internal_failure', channels: ['Monitoring Tools', 'ServiceNow'],
    titles: ['Delivery fleet GPS/tracking system down', 'Route optimization outage affecting delivery crews'],
    descriptions: ['The delivery fleet GPS and route-tracking system is down, preventing dispatch from optimizing delivery routes and leaving customers without accurate delivery-window updates.'],
    rootCause: 'A third-party fleet-telematics API changed its authentication scheme without advance notice, breaking the integration.',
    fix: 'Applied an emergency patch to support the new authentication scheme, restored tracking, and proactively notified customers of delivery-window uncertainty during the outage.',
    sop: 'SOP-LOG-009: Third-party telematics integrations require a monitored health-check endpoint with automatic on-call paging on failure.',
    prevention: 'Add a monitored health-check endpoint for all third-party telematics integrations with automatic paging.',
    severity: 'critical', riskLevel: 'high', impact: [2000, 30000], weight: 4, requiresApproval: false, approvalTeam: null, resolutionMinutes: [30, 240],
  },
  {
    id: 'if-security-suspicious-login', category: 'internal_failure', channels: ['Security Operations', 'ServiceNow'],
    titles: ['Suspicious login attempts detected on employee portal', 'Potential credential stuffing attack, internal systems'],
    descriptions: ['Security monitoring flagged a burst of failed login attempts against the employee portal from distributed IP addresses, indicating a possible credential stuffing attempt.'],
    rootCause: 'Automated credential-stuffing attack leveraging a leaked third-party credential list; the portal lacked rate limiting on login attempts.',
    fix: 'Blocked the offending IP ranges, enforced MFA for affected accounts, and implemented login rate limiting.',
    sop: 'SOP-SEC-001: Any credential stuffing pattern triggers automatic IP throttling and mandatory password reset for targeted accounts.',
    prevention: 'Enforce MFA and login rate-limiting by default across all employee-facing portals.',
    severity: 'critical', riskLevel: 'high', impact: [3000, 100000], weight: 4, requiresApproval: true, approvalTeam: 'Security Operations', resolutionMinutes: [15, 120],
  },
  {
    id: 'if-network-outage-showroom', category: 'internal_failure', channels: ['Monitoring Tools', 'ServiceNow'],
    titles: ['Network outage at showroom {storeId}', 'Showroom connectivity down, {city} location'],
    descriptions: ['Monitoring tools detected a full network outage at showroom {storeId} in {city}, impacting POS, the room-planner tablets, and card payments.'],
    rootCause: 'ISP fiber cut in the local area combined with failure of the backup 4G failover router to engage automatically.',
    fix: 'Engaged the ISP for emergency repair, manually triggered the failover router, and dispatched a field technician.',
    sop: 'SOP-NET-006: Showroom network outages lasting >10 minutes trigger an automatic failover verification call from the NOC.',
    prevention: 'Add automated failover-verification checks to the NOC\'s monitoring for every showroom\'s backup router.',
    severity: 'critical', riskLevel: 'high', impact: [2000, 35000], weight: 5, requiresApproval: false, approvalTeam: null, resolutionMinutes: [30, 240],
  },
  {
    id: 'if-employee-itsm-access', category: 'internal_failure', channels: ['ITSM', 'ServiceNow'],
    titles: ['New hire unable to access core systems - plant/DC {storeId}', 'Access provisioning delay for employee onboarding'],
    descriptions: ['New employee onboarding at plant/DC/showroom {storeId} in {city} is delayed because core system access (email, POS, production-scheduling terminal) was not provisioned on the start date.'],
    rootCause: 'Identity provisioning workflow failed silently due to a mismatched employee ID format from the HR system feed.',
    fix: 'Manually provisioned access, corrected the ID mapping in the provisioning workflow, and notified the HR system owner.',
    sop: 'SOP-ITSM-010: Access provisioning failures must alert the IT Service Desk immediately; manual fallback within 2 hours.',
    prevention: 'Add automated validation of the HR-to-IT identity feed to catch ID-format mismatches before go-live.',
    severity: 'medium', riskLevel: 'medium', impact: [200, 2000], weight: 6, requiresApproval: false, approvalTeam: null, resolutionMinutes: [30, 180],
  },
  {
    id: 'if-devops-deploy-failure', category: 'internal_failure', channels: ['DevOps', 'Jira'],
    titles: ['Production deployment failure - room-planner / configurator service', 'CI/CD pipeline broke release, checkout service'],
    descriptions: ['A production deployment to the 3D room-planner / furniture configurator service failed mid-rollout, leaving a subset of servers on an inconsistent version.'],
    rootCause: 'A database migration script in the release was not backward compatible with the previous service version during a rolling deployment.',
    fix: 'Rolled back to the previous stable version, fixed the migration script for backward compatibility, and re-deployed with a staged rollout.',
    sop: 'SOP-DEVOPS-003: All DB migrations must be backward compatible for rolling deploys; a canary stage is mandatory.',
    prevention: 'Make canary rollout and backward-compatible migrations a mandatory CI gate for every release.',
    severity: 'high', riskLevel: 'high', impact: [3000, 50000], weight: 5, requiresApproval: false, approvalTeam: null, resolutionMinutes: [15, 90],
  },
  {
    id: 'if-monitoring-alert-storm', category: 'internal_failure', channels: ['Monitoring Tools', 'DevOps'],
    titles: ['Alert storm from order management service', 'Excessive error-rate alerts, order management system'],
    descriptions: ['The order management service is generating a high volume of error alerts, indicating a possible cascading failure in downstream inventory or production-scheduling dependencies.'],
    rootCause: 'A downstream production-scheduling microservice began returning malformed responses after a schema change, cascading errors upstream.',
    fix: 'Rolled back the schema change, added contract testing between services, and tuned alert thresholds to reduce noise.',
    sop: 'SOP-SRE-017: Schema changes to shared services require contract-test validation in CI before merge.',
    prevention: 'Require contract testing between dependent services before merge to catch breaking schema changes early.',
    severity: 'high', riskLevel: 'medium', impact: [1000, 15000], weight: 5, requiresApproval: false, approvalTeam: null, resolutionMinutes: [15, 120],
  },
  {
    id: 'if-jira-sla-breach', category: 'internal_failure', channels: ['Jira', 'ITSM'],
    titles: ['IT support SLA breach on ticket backlog', 'Jira service desk backlog exceeding SLA, plant/showroom IT'],
    descriptions: ['Internal IT support tickets for showroom and plant operations are breaching resolution SLA due to a backlog spike in the service desk queue.'],
    rootCause: 'Reduced on-call staffing during a holiday period combined with an unusually high volume of hardware failure tickets from showroom POS terminals.',
    fix: 'Brought in additional on-call support, triaged and prioritized aging tickets, and adjusted the staffing schedule for future peak periods.',
    sop: 'SOP-ITSM-005: Ticket queue depth exceeding 150% of baseline triggers automatic staffing escalation.',
    prevention: 'Add proactive staffing-escalation triggers tied to ticket-queue depth instead of manual detection.',
    severity: 'medium', riskLevel: 'low', impact: [500, 5000], weight: 5, requiresApproval: false, approvalTeam: null, resolutionMinutes: [240, 1440],
  },
  {
    id: 'if-qc-scanner-fault', category: 'internal_failure', channels: ['Monitoring Tools', 'ServiceNow'],
    titles: ['Quality-control vision-inspection scanner malfunction, plant {storeId}', 'QC scanner false-pass rate spike, plant {storeId}'],
    descriptions: ['The automated vision-inspection scanner used for final quality control at plant {storeId} is showing an elevated false-pass rate, risking defective units reaching dispatch.'],
    rootCause: 'A camera lens on the inspection rig accumulated sawdust residue, degrading image quality below the detection-model\'s confidence threshold.',
    fix: 'Cleaned and recalibrated the inspection rig, added a defective-unit recall for the affected shift\'s output, and added a daily lens-cleaning checklist.',
    sop: 'SOP-QA-009: Vision-inspection rigs require a daily lens-cleaning and calibration checklist before the first shift.',
    prevention: 'Add a mandatory daily lens-cleaning and calibration checklist before the first shift on every inspection rig.',
    severity: 'high', riskLevel: 'medium', impact: [1500, 25000], weight: 4, requiresApproval: false, approvalTeam: null, resolutionMinutes: [60, 360],
  },
  {
    id: 'if-security-data-exposure', category: 'internal_failure', channels: ['Security Operations', 'DevOps'],
    titles: ['Misconfigured storage bucket exposed internal data', 'Security review flags open access on analytics data store'],
    descriptions: ['A routine security audit found a cloud storage bucket used by the analytics team configured with overly permissive public access, potentially exposing customer order data.'],
    rootCause: 'The storage bucket policy was set to public during a testing phase and never reverted before the project moved to production.',
    fix: 'Immediately restricted bucket access, rotated any potentially exposed credentials, and audited all buckets for similar misconfiguration.',
    sop: 'SOP-SEC-011: All storage buckets must pass automated public-access scanning before production promotion.',
    prevention: 'Add automated public-access scanning as a mandatory gate before any storage bucket reaches production.',
    severity: 'critical', riskLevel: 'high', impact: [5000, 150000], weight: 3, requiresApproval: true, approvalTeam: 'Security & Legal', resolutionMinutes: [60, 480],
  },
];

export function allArchetypes() {
  return [...CUSTOMER_ARCHETYPES, ...INTERNAL_ARCHETYPES];
}

export function buildContext() {
  return {
    brand: pick(RETAIL_BRANDS),
    city: pick(CITIES),
    storeId: randomStoreId(),
    orderId: randomOrderId(),
    product: pick(FURNITURE_PRODUCTS),
    days: randInt(1, 12),
    amount: randFloat(9, 850, 2),
  };
}
