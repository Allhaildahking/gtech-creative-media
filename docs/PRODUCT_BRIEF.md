# GTECH Creative Media — Product Brief

## 1. Product vision

Create a complete digital home for GTECH Creative Media: a connected platform for presenting the brand, running client operations, delivering creative work, and building a network of creatives.

The product must not be limited to a conventional photography website or booking form.

## 2. Business context

GTECH provides creative services including:

- Photography
- Videography
- Cinematography
- Content creation
- Event coverage
- Graphic design

Client discovery and communication currently happen mainly through Instagram, TikTok, and WhatsApp. Enquiries, bookings, payments, and production arrangements are largely handled manually.

## 3. Problems to solve

- Enquiries are spread across several social platforms.
- Booking details, upcoming shoots, and payment status are difficult to track centrally.
- Services, packages, and past work need a stronger presentation.
- Client communication and follow-ups need better organisation.
- Delivered media needs a reliable and private way to reach clients.
- Creatives need better opportunities to discover one another and collaborate.

## 4. Connected product areas

### A. Public experience

- Brand introduction and GTECH story
- Services and package information
- Portfolio and featured projects
- Announcements, promotions, and upcoming activities
- Team and collaborator information
- Contact channels and frequently asked questions
- Booking and enquiry entry points

### B. Client and member experience

- Optional account registration and sign-in; clients may also complete bookings as guests.
- Booking history and status
- Payment status and shoot details
- Updates and notifications
- Private galleries for delivered photos and videos
- Creative profiles and community participation

### C. GTECH Studio (administration)

- Golden is the sole administrator at launch.
- The system should allow Golden to add staff accounts with assigned permissions when GTECH builds its team.
- Booking review, approval, and status management
- Client records and communication context
- Payment tracking
- Service and package management
- Portfolio and media management
- Announcement publishing
- Community and comment moderation
- Operational statistics and reporting

### D. Creative community

- Profiles for photographers, models, videographers, designers, content creators, and brands
- Sharing creative work and projects
- Likes and comments
- Discovering other creatives
- Challenges, activities, and announcements
- Collaboration opportunities

Community features should be designed as part of the wider product, but must not delay the core business workflows.

## 5. Booking and payment workflow requirements

The confirmed booking rules are:

- A client, including a guest, selects a service/package and a preferred booking date.
- Before accepting payment, the system checks whether that date is already booked or temporarily held.
- GTECH allows **one booking per calendar day**. Once a booking is confirmed, that date is unavailable to other clients.
- If the date is available, the system places a temporary hold for **15 minutes** while the client completes the required deposit payment.
- If the deposit payment is successfully verified within the hold period, the booking is automatically confirmed and the date becomes unavailable.
- If payment fails or the 15-minute hold expires without verified payment, the hold is released and the date becomes available again.
- Availability checks and temporary holds must be handled atomically so two clients cannot reserve the same date at the same time.
- The approved payment split is **60% deposit and 40% balance**.
- The 60% deposit is non-refundable once the booking is confirmed.
- Clients must contact Golden directly to request a cancellation. Cancellation requests and any rescheduling or refund decisions are handled manually by Golden; the platform does not automatically cancel bookings or issue refunds.
- GTECH administrators can manually block dates when the business is unavailable. Blocked dates cannot be selected or temporarily held by clients.
- After the shoot and editing are complete, the client can view watermarked previews of the finished photos/videos.
- The client must pay the outstanding balance before the platform unlocks the original, full-quality files for download.
- Clients should be able to view their booking status, payment status, and media-delivery status.

The following details still need confirmation:

- Final deposit percentage and when the remaining balance is due
- Supported payment methods and payment verification provider
- Detailed rescheduling, exceptional refund, and no-show handling
- Which GTECH team roles are allowed to block dates
- Booking time zone and date cut-off rules
- Preview access details, including whether previews can be viewed only inside the client account

## 6. Experience and approved visual direction

GTECH selected the cinematic dark concept shown in the approved homepage mockup.

### Visual language

- Near-black and deep charcoal foundations
- Dramatic red lighting and restrained red accents
- Gold/yellow for primary calls to action and important highlights
- White typography for strong contrast
- Frosted-glass navigation, floating panels, and layered surfaces
- Large, cinematic photography and video-led storytelling
- Bold, editorial typography and clear content hierarchy

The GTECH logo and brand identity should remain prominent. The reference mockup is the visual direction, not a requirement to copy every desktop layout literally.

### Interaction language

The platform should feel responsive and tactile, not like a static template.

- Clear feedback on taps, clicks, and form actions
- Thoughtful hover states on pointer devices
- Smooth transitions and restrained motion
- Responsive galleries and media previews
- Layered surfaces and glass-style effects where they improve clarity
- Mobile-first interaction patterns that translate the visual direction to touch screens
- Strong performance on everyday mobile devices
- Accessibility, readable contrast, and reduced-motion support

The selected mockup is a desktop visual reference. Mobile and tablet layouts must be deliberately designed rather than compressed versions of the desktop screen.

## 7. Delivery priorities

1. Establish the public brand experience and core business workflows.
2. Add client accounts, booking visibility, and private media delivery.
3. Expand into creative profiles, discovery, and collaboration.
4. Add further automation, notifications, loyalty, and analytics as requirements become clear.

See [ROADMAP.md](ROADMAP.md) for the staged plan.

## 8. Open product decisions

The following need confirmation before the related features are implemented:

- Final payment split, methods, and payment verification provider
- Cancellation, rescheduling, and refund policy
- Staff roles and permission levels to define when the team is formed
- Media storage, delivery, download permissions, and retention
- Community moderation and reporting rules
- Whether collaboration opportunities need applications, direct messaging, or both
- Notification channels and user preferences
- Final responsive layouts, detailed design tokens, and approved production brand assets

## 9. Product quality bar

The platform should be cohesive, secure, reliable, easy to use, and genuinely useful to GTECH's daily operations. Visual polish must support working features, not substitute for them.
