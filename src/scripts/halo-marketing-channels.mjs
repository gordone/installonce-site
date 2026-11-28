export const campaignNames = {
  holiday: 'Launch / Holiday Gifting',
  'seven-days': 'New Year 1-60-7',
  january: 'Post-New Year Change',
};

export const channels = [
  { id: 'metadata', title: 'Metadata & keywords', platforms: 'Amazon, Ingram, retailer listings',
    sources: ['Retail'] },
  { id: 'social', title: 'Social media', platforms: 'TikTok / BookTok, LinkedIn, Facebook, Instagram / Bookstagram, Substack, YouTube',
    sources: ['Organic social', 'Creator outreach'] },
  { id: 'paid', title: 'Paid advertising', platforms: 'Facebook, Instagram, Amazon Ads, creator sponsorships',
    sources: ['Meta Ads', 'Paid media', 'Creator sponsorship'] },
  { id: 'owned', title: 'Website, word of mouth & email', platforms: 'Website sharing, referrals, permissioned email',
    sources: ['Email', 'Website', 'Referrals'] },
  { id: 'earned', title: 'Book reviews & publicity', platforms: 'Review copies, press, podcasts, newsletters, broadcast',
    sources: ['Earned outreach', 'Publicity', 'Review copies', 'Customer reviews', 'Broadcast'] },
];

export const lanes = [
  { id: 'prepare', title: 'Prepare' },
  { id: 'activate', title: 'Activate & distribute' },
  { id: 'follow-up', title: 'Follow up & measure' },
];

// These IDs are shared with the production runner's draft templates.
const processes = {
  1: ['prepare', 'Generate a listing audit worksheet by format.', 'Verify ISBNs, retailer links, and availability; correct listings in the publisher accounts.'],
  2: ['activate', 'Prepare email copy and a call to action for review.', 'Verify recipients opted in, approve the copy and link, and send from the email platform.'],
  3: ['prepare', 'Generate seed phrases and a research worksheet.', 'Confirm the target reader, check search evidence, and approve a shortlist.'],
  4: ['activate', 'Draft a retailer keyword assignment worksheet.', 'Approve the terms, update Amazon and Ingram, and verify the live listings.'],
  5: ['prepare', 'Prepare a media and creator pitch-list worksheet.', 'Research real contacts and check audience fit and submission routes.'],
  6: ['prepare', 'Prepare a creator-vetting worksheet.', 'Review creator content and confirm public contact routes.'],
  7: ['prepare', 'Draft a platform brief with format and attribution ideas.', 'Choose platforms and audiences, approve messaging, and confirm tracking.'],
  8: ['prepare', 'Outline the press release and tailored pitches.', 'Verify publication details, approve claims and assets, and sign off on the copy.'],
  9: ['activate', 'Prepare a reusable pitch draft for vetted creators.', 'Personalize each pitch, approve the outreach, and send it.'],
  10: ['activate', 'Prepare a review-copy fulfillment checklist.', 'Confirm recipient consent and format; send the digital copy or ship the physical copy and log it.'],
  11: ['follow-up', 'Draft a neutral review follow-up.', 'Check platform rules, send the optional request, and record results without soliciting a particular rating.'],
  12: ['activate', 'Draft social copy with a placeholder for the tracked link.', 'Approve assets and links, schedule or publish posts, and record activations.'],
  13: ['activate', 'Prepare a publicity outreach and coverage worksheet.', 'Send tailored pitches and track replies and coverage.'],
  14: ['follow-up', 'Outline the creator post deck and disclosure reminders.', 'Approve assets, deliver the deck, and verify published content and disclosures.'],
  15: ['activate', 'Draft a capped Meta pilot brief.', 'Approve spend and the stop rule, launch the ads, and monitor performance.'],
  16: ['activate', 'Draft a brief for comparing an additional channel such as Amazon Ads.', 'Verify Amazon Ads eligibility or pick another channel, approve spend, and evaluate the pilot.'],
  17: ['activate', 'Draft a sponsorship brief covering rights, disclosure, and attribution.', 'Choose creators, approve fees, negotiate agreements, and verify disclosures.'],
  18: ['activate', 'Prepare a fulfillment and cost worksheet.', 'Approve materials and budget, pack and ship boxes, and log deliveries.'],
  19: ['prepare', 'Outline a broadcast pitch with a 60-second demonstration.', 'Vet producers and segments, approve the pitch, and track responses.'],
};

export function activityWorkflow(row) {
  const channel = row.id === 18 ? 'earned' : channels.find(item => item.sources.includes(row.channel))?.id;
  const [lane, automation, manual] = processes[row.id] ?? [
    'prepare', null, 'Review the next action and record the outcome.',
  ];
  return { channel, lane, automation, manual };
}

export function activityDependencies(row, activities, milestones) {
  const dependencies = [];
  if (row.milestone_step != null) {
    const milestone = milestones.find(item => item.step === row.milestone_step);
    dependencies.push({ title: milestone?.title ?? 'Production milestone #' + row.milestone_step,
      met: !!milestone?.verified, href: '/admin/production/' });
  }
  if (row.prerequisite_id != null) {
    const prerequisite = activities.find(item => item.id === row.prerequisite_id);
    dependencies.push({ title: prerequisite?.title ?? 'Activity #' + row.prerequisite_id,
      met: prerequisite?.status === 'Completed', activity: prerequisite?.id });
  }
  return dependencies;
}
