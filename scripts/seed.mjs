import 'dotenv/config';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

import User from '../src/models/User.js';
import Customer from '../src/models/Customer.js';
import ServiceCategory from '../src/models/ServiceCategory.js';
import Service from '../src/models/Service.js';
import Pricing from '../src/models/Pricing.js';
import Testimonial from '../src/models/Testimonial.js';
import Faq from '../src/models/Faq.js';
import CaseStudy from '../src/models/CaseStudy.js';
import BlogPost from '../src/models/BlogPost.js';
import Order from '../src/models/Order.js';
import OrderItem from '../src/models/OrderItem.js';
import TrialRequest from '../src/models/TrialRequest.js';
import ContactEnquiry from '../src/models/ContactEnquiry.js';
import AdminUser from '../src/models/AdminUser.js';
import WebsiteSetting from '../src/models/WebsiteSetting.js';

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/digi5_studios';

async function seed() {
  console.log('Connecting to MongoDB:', MONGODB_URI.replace(/\/\/([^:]+):([^@]+)@/, '//<credentials>@'));
  await mongoose.connect(MONGODB_URI);

  // 1. Admin Users (RBAC) — NEVER seed hardcoded default passwords in production
  if (process.env.NODE_ENV === 'production') {
    console.log('Production mode: skipping default AdminUsers seed. Use `node scripts/create-admin.mjs` with env credentials.');
  } else {
    const adminEmail = process.env.ADMIN_SEED_EMAIL || 'admin@digi5studios.com';
    const adminPassword = process.env.ADMIN_SEED_PASSWORD;
    if (adminPassword && adminPassword.length >= 12) {
      const devSeeds = [
        { name: 'Super Administrator', email: adminEmail, password: adminPassword, role: 'super_admin' },
      ];
      for (const a of devSeeds) {
        const existing = await AdminUser.findOne({ email: a.email });
        if (!existing) {
          const passwordHash = await bcrypt.hash(a.password, 12);
          await AdminUser.create({
            name: a.name,
            email: a.email,
            passwordHash,
            role: a.role,
            isActive: true,
          });
        }
      }
      console.log('Seeded local dev AdminUser from env');
    } else {
      console.log('Skipping AdminUsers seed (set ADMIN_SEED_PASSWORD >= 12 chars or run scripts/create-admin.mjs).');
    }
  }

  // 2. WebsiteSettings
  await WebsiteSetting.findOneAndUpdate(
    { key: 'global' },
    {
      $setOnInsert: {
        key: 'global',
        brandName: 'Digi5 Studios',
        legalName: 'A&M Digi5 Studios Pvt Ltd',
        tagline: 'Photo editing that sells',
        contactEmail: 'reachus@digi5studios.com',
        whatsappNumber: '919718915322',
        location: 'New Delhi, India',
        foundedYear: 2009,
        trustpilotRating: '4.3',
        trustpilotUrl: 'https://www.trustpilot.com/review/digi5studios.com',
        homepage: {
          heroBadge: '24-HOUR TURNAROUND',
          heroTitlePrefix: 'Photo editing that',
          heroTitleHighlight: 'sells',
          heroSubtitle:
            '17+ years. 100K images/month. Trusted by e-commerce brands, dealerships, and fashion studios across 20+ countries.',
          ctaHeadline: 'See the quality before you pay',
          ctaSubtitle:
            'Send up to 3 images. Free processing, 24-hour delivery. No credit card required.',
          stickyPromoText: 'Try us free — send 3 images, get retouched samples in 24 hours',
          stats: [
            { value: 17, suffix: '+', label: 'Years of experience' },
            { value: 100, suffix: 'K/mo', label: 'Images processed' },
            { value: 250, suffix: '+', label: 'Expert editors' },
            { value: 20, suffix: '+', label: 'Countries served' },
          ],
          showStickyBar: true,
          showWhatsappFab: true,
        },
        orderSlaNotice:
          'Orders sent between 7:00 AM – 10:00 PM IST receive a response within 2 hours. Orders outside these hours are responded to within 6–8 hours.',
      },
    },
    { upsert: true, new: true }
  );
  console.log('Seeded WebsiteSettings');

  // 3. ServiceCategories
  const categoriesData = [
    {
      name: 'Product Photo Editing and enhancement',
      slug: 'product-photo-editing',
      shortName: 'Product retouching',
      description: 'Clean studio retouching, color accuracy, dust removal, shadows, and ghost mannequin.',
      icon: 'Package',
      sortOrder: 1,
    },
    {
      name: 'Automotive Photo Editing Services',
      slug: 'automotive-photo-editing',
      shortName: 'Automotive editing',
      description: 'Dealership-ready vehicle cutouts, showroom swaps, window tint cleanup, and 360° spins.',
      icon: 'Car',
      sortOrder: 2,
    },
    {
      name: 'Clipping Path and background removal',
      slug: 'clipping-path',
      shortName: 'Clipping & masking',
      description: 'Hand-drawn pen tool clipping paths and alpha channel masking from simple to super complex.',
      icon: 'Scissors',
      sortOrder: 3,
    },
    {
      name: 'Fashion and Portrait Editing',
      slug: 'fashion-portrait',
      shortName: 'Fashion & beauty',
      description: 'Natural editorial skin retouching, body sculpting, hair cleanup, and color grading.',
      icon: 'Sparkles',
      sortOrder: 4,
    },
    {
      name: 'Real Estate Photo Editing',
      slug: 'real-estate',
      shortName: 'Real estate editing',
      description: 'HDR blending, twilight sky replacements, vertical alignment, and distraction removal.',
      icon: 'Home',
      sortOrder: 5,
    },
    {
      name: 'Creative Compositing & High-End Retouching',
      slug: 'creative-compositing',
      shortName: 'Creative compositing',
      description: 'Luxury jewelry retouching, multi-plate campaign composites, and bespoke visual effects.',
      icon: 'Layers',
      sortOrder: 6,
    },
  ];

  const categoryMap = {};
  for (const cat of categoriesData) {
    const doc = await ServiceCategory.findOneAndUpdate(
      { slug: cat.slug },
      { $set: cat },
      { upsert: true, new: true }
    );
    categoryMap[cat.slug] = doc;
  }
  console.log('Seeded ServiceCategories');

  // 4. Services (All 8 Service Detail Pages)
  const servicesData = [
    {
      categoryId: categoryMap['product-photo-editing']._id,
      title: 'E-commerce Image Editing',
      slug: 'ecommerce-image-editing',
      navLabel: 'eCommerce Image Editing',
      badge: '24-HOUR TURNAROUND',
      startingPrice: '0.20',
      priceRangeLabel: 'From $0.20/Image',
      shortDescription:
        'Background removal, color correction, alignment, and marketplace-ready product enhancement for Amazon, Shopify & global brands.',
      heroHeadline: 'Ecommerce Image Editing from',
      heroHighlight: '$0.20/Image',
      heroSubtitle:
        'Images that sell harder — edited by pros, delivered in 24 hours. Product photo retouching, clipping path, background removal & color correction with rigorous QC on every image.',
      heroBullets: [
        'From $0.20/image — volume discounts for bulk orders',
        '24-hour turnaround, 10–15 years of editing experience',
        'Free trial: send up to 3 images, see the quality before you pay',
      ],
      beforeImage: '/images/showcase/ecommerce-before.jpg',
      afterImage: '/images/showcase/ecommerce-after.jpg',
      sliderCaption: 'Pure white backdrop, natural contact shadow & crisp color accuracy',
      showInlineTrialForm: true,
      showOnHomepage: true,
      sortOrder: 1,
      includedServices: [
        { title: 'Color correction', description: 'True-to-life white balance, exposure balancing, and consistent SKU tones.', priceHint: 'From $0.20/img' },
        { title: 'Alpha masking', description: 'Fine edge preservation for translucent bottles, hair, fur, and mesh textures.', priceHint: 'From $6.00/img' },
        { title: 'Ghost mannequin', description: 'Seamless neck-joint and hollow 3D garment presentation for apparel catalogs.', priceHint: 'From $2.00/img' },
        { title: 'Body & skin editing', description: 'Natural on-model lookbook cleanup keeping authentic skin texture intact.', priceHint: 'From $2.00/img' },
        { title: 'Shadow & reflection', description: 'Natural drop shadows, cast shadows, and glossy reflections for depth.', priceHint: 'From $0.30/img' },
        { title: 'Apparel alignment', description: 'Symmetry correction, wrinkle smoothing, and uniform margin cropping.', priceHint: 'From $1.00/img' },
      ],
      workflowSteps: [
        { step: '01', title: 'Upload or share folder', description: 'Send raw JPG, PNG, TIFF, PSD, or RAW files via our uploader, Drive, Dropbox, or FTP.' },
        { step: '02', title: 'Dedicated production team', description: 'Your assigned editors follow your exact marketplace specs (Amazon, Shopify, Zalando).' },
        { step: '03', title: '3-tier quality check', description: 'Every image passes edge inspection, color calibration, and dimension verification.' },
        { step: '04', title: '24-hour delivery', description: 'Download ready-to-publish assets formatted to your exact pixel, DPI, and naming rules.' },
      ],
      seo: {
        metaTitle: 'E-Commerce Image Editing Services from $0.20/Image | Digi5 Studios',
        metaDescription: 'High-volume e-commerce photo editing delivered in 24 hours. Background removal, color correction, ghost mannequin & product retouching starting at $0.20/image.',
      },
    },
    {
      categoryId: categoryMap['product-photo-editing']._id,
      title: 'Apparel & Ghost Mannequin Editing',
      slug: 'apparel-image-editing',
      navLabel: 'Apparel Image Editing',
      badge: 'HOLLOWMAN SPECIALISTS',
      startingPrice: '2.00',
      priceRangeLabel: 'From $2.00/Image',
      shortDescription:
        'Seamless 3D ghost mannequin neck joints, garment symmetry alignment, wrinkle reduction, and color variant creation.',
      heroHeadline: 'Ghost Mannequin & Apparel Editing from',
      heroHighlight: '$2.00/Image',
      heroSubtitle:
        'Give flat or mannequin apparel shots a crisp, sculpted 3D look that lifts fashion conversion rates without studio reshoot costs.',
      heroBullets: [
        'Precision neck-joint & inner-lining compositing',
        'Consistent hanger, flat-lay, and on-model alignment',
        'Accurate fabric color matching across seasonal SKUs',
      ],
      beforeImage: '/images/showcase/ghost-mannequin-before.jpg',
      afterImage: '/images/showcase/ghost-mannequin-after.jpg',
      sliderCaption: '3D hollowman neck joint with crisp fabric texture and natural shape',
      showInlineTrialForm: false,
      showOnHomepage: true,
      sortOrder: 2,
      includedServices: [
        { title: '3D Neck & Bottom Joint', description: 'Merge exterior and inner-collar shots into a clean hollowman garment.', priceHint: '$2.00/img' },
        { title: 'Wrinkle & Crease Cleanup', description: 'Remove distracting folds while retaining natural drape and fabric weave.', priceHint: '$1.00/img' },
        { title: 'Garment Symmetry Alignment', description: 'Balance sleeves, collars, hems, and torso proportions across every SKU.', priceHint: '$1.00/img' },
        { title: 'Color Variant Recoloring', description: 'Generate accurate colorways from a single studio shoot using Pantone/hex refs.', priceHint: '$0.50/img' },
        { title: 'Lint, Tag & Pin Removal', description: 'Erase styling clips, loose threads, dust, and stray pins seamlessly.', priceHint: '$0.30/img' },
        { title: 'Uniform Cropping & Margins', description: 'Standardize aspect ratio and padding across your entire fashion catalog.', priceHint: 'Included free' },
      ],
      workflowSteps: [
        { step: '01', title: 'Shoot front & inside label', description: 'Photograph garments on a mannequin plus a quick inner-neck insert shot.' },
        { step: '02', title: 'Hand-drawn masking', description: 'Editors isolate collars, cuffs, and fabric edges with pixel-accurate pen paths.' },
        { step: '03', title: '3D hollowman blending', description: 'Inner lining is stitched with realistic interior shading and drop shadows.' },
        { step: '04', title: 'Catalog-ready delivery', description: 'Receive uniformly aligned, color-accurate apparel assets within 24 hours.' },
      ],
      seo: {
        metaTitle: 'Ghost Mannequin & Apparel Photo Editing from $2.00 | Digi5 Studios',
        metaDescription: 'Professional ghost mannequin, neck-joint, wrinkle smoothing, and apparel alignment services for fashion brands. 24-hour delivery and free 3-image trial.',
      },
    },
    {
      categoryId: categoryMap['product-photo-editing']._id,
      title: 'Product Photo Editing & Enhancement',
      slug: 'product-photo-editing-and-enhancement',
      navLabel: 'Product Photo Editing and enhancement',
      badge: 'STUDIO-GRADE RETOUCHING',
      startingPrice: '0.20',
      priceRangeLabel: 'From $0.20/Image',
      shortDescription:
        'Studio dust removal, scratch repair, natural reflection creation, distraction cleanup, and true-to-life color calibration.',
      heroHeadline: 'Product Photo Editing & Enhancement from',
      heroHighlight: '$0.20/Image',
      heroSubtitle:
        'Turn raw studio shots into conversion-ready catalog imagery. Ideal for footwear, cosmetics, electronics, furniture, and luxury accessories.',
      heroBullets: [
        'Dust, fingerprint, scratch, and glare removal',
        'Natural contact shadows and mirror reflections',
        'Color matching for multi-variant product catalogs',
      ],
      beforeImage: '/images/showcase/ecommerce-before.jpg',
      afterImage: '/images/showcase/ecommerce-after.jpg',
      sliderCaption: 'Spotless surfaces, rich tonal contrast & calibrated product colors',
      showInlineTrialForm: false,
      showOnHomepage: false,
      sortOrder: 3,
      includedServices: [
        { title: 'Color Correction', description: 'White balance, exposure, and contrast tuning for consistent brand look.', priceHint: '$0.20/img' },
        { title: 'Dust & Blemish Removal', description: 'Eliminate lint, smudges, fingerprints, and studio floor dust.', priceHint: '$0.30/img' },
        { title: 'Distraction Removal', description: 'Remove stands, props, wires, and unwanted reflections.', priceHint: '$0.50/img' },
        { title: 'Natural Shadows & Reflections', description: 'Ground products realistically on pure white or styled surfaces.', priceHint: '$0.30/img' },
        { title: 'Product Recoloring', description: 'Create multiple color SKUs from one hero photograph.', priceHint: '$0.50/img' },
        { title: 'Packaging & Label Crispness', description: 'Sharpen typography, barcodes, and embossing without halos.', priceHint: '$0.50/img' },
      ],
      seo: {
        metaTitle: 'Product Photo Editing & Enhancement Services | Digi5 Studios',
        metaDescription: 'Professional product retouching, dust removal, natural shadow creation, and color correction starting at $0.20/image.',
      },
    },
    {
      categoryId: categoryMap['automotive-photo-editing']._id,
      title: 'Automotive Photo Editing Services',
      slug: 'automotive-photo-editing-services',
      navLabel: 'Automotive Photo Editing Services',
      badge: 'DEALERSHIP & 360° READY',
      startingPrice: '0.30',
      priceRangeLabel: 'From $0.30/Image',
      shortDescription:
        'Normal Cut & Complete Cut background swaps, custom branded dealership showrooms, window tint balancing, and 360° spin processing.',
      heroHeadline: 'Automotive Photo Editing Services from',
      heroHighlight: '$0.30/Image',
      heroSubtitle:
        'Transform lot photos into cohesive digital showrooms. Built for high-volume dealerships, marketplaces, and automotive photographers.',
      heroBullets: [
        'Normal Cut ($0.30) & Complete Cut ($0.60) showroom replacement',
        'Custom branded backdrops, floor shadows & license plate masking',
        'Fast turnaround for daily inventory uploads & 360° spins',
      ],
      beforeImage: '/images/showcase/automotive-before.jpg',
      afterImage: '/images/showcase/automotive-after.jpg',
      sliderCaption: 'Complete cut showroom swap with clean glass reflections & realistic ground shadow',
      showInlineTrialForm: false,
      showOnHomepage: true,
      sortOrder: 4,
      includedServices: [
        { title: 'Normal Cut', description: 'Replace cluttered lot background while retaining natural road surface and shadows.', priceHint: '$0.30/img' },
        { title: 'Complete Cut', description: 'Full background & ground swap into your branded studio showroom with realistic shadows.', priceHint: '$0.60/img' },
        { title: 'Window Tint Removal', description: 'Clear distracting reflections and balance window tint for clean interior visibility.', priceHint: '$0.30/img' },
        { title: 'License Plate Branding', description: 'Swap or mask registration plates with your dealership logo cleanly.', priceHint: 'Included on request' },
        { title: '360° Interior & Exterior Spins', description: 'Frame-consistent masking and color balance across full turntable sets.', priceHint: 'Volume quote' },
        { title: 'Dent, Scratch & Reflection Fix', description: 'Clean camera-man reflections and minor paint blemishes from glossy panels.', priceHint: '$0.60/img' },
      ],
      comparisonTiers: [
        { name: 'Normal Cut', price: '$0.30 / image', description: 'Background replaced cleanly above the horizon; original road and under-car shadow preserved.', examples: 'Ideal for fast lot-to-web listing turnaround' },
        { name: 'Complete Cut', price: '$0.60 / image', description: 'Vehicle extracted 100% and placed on custom studio floor + branded wall with new contact shadows.', examples: 'Ideal for flagship showrooms & marketplaces' },
        { name: 'Tint Removal', price: '$0.30 / image', description: 'Window transparency normalized and distracting outdoor reflections removed.', examples: 'Compliant dealership merchandising' },
      ],
      seo: {
        metaTitle: 'Automotive Photo Editing & Car Background Replacement from $0.30 | Digi5 Studios',
        metaDescription: 'Dealership car photo editing, Normal Cut, Complete Cut showroom swaps, window tint cleanup & 360° spin retouching starting at $0.30/image.',
      },
    },
    {
      categoryId: categoryMap['clipping-path']._id,
      title: 'Clipping Path & Background Removal',
      slug: 'clipping-path-and-background-removal',
      navLabel: 'Clipping Path and background removal',
      badge: '100% HAND-DRAWN PEN TOOL',
      startingPrice: '0.25',
      priceRangeLabel: 'From $0.25/Image',
      shortDescription:
        'Razor-sharp hand-drawn Photoshop clipping paths, multi-path isolation, and fine alpha channel masking for hair, fur, and jewelry.',
      heroHeadline: 'Clipping Path & Background Removal from',
      heroHighlight: '$0.25/Image',
      heroSubtitle:
        'Zero jagged AI halos. Every cutout is hand-traced in Adobe Photoshop by experienced specialists for print and zoom-in e-commerce clarity.',
      heroBullets: [
        '6 clear complexity tiers from Simple ($0.25) to Alpha Masking ($6.00)',
        'Named Photoshop paths, transparent PNG, or pure #FFFFFF backgrounds',
        'Up to 10,000+ cutouts processed daily with 99.8% QC accuracy',
      ],
      beforeImage: '/images/showcase/clipping-before.jpg',
      afterImage: '/images/showcase/clipping-after.jpg',
      sliderCaption: 'Precision hand-drawn clipping path & sparkle enhancement for intricate jewelry',
      showInlineTrialForm: false,
      showOnHomepage: true,
      sortOrder: 5,
      includedServices: [
        { title: 'Simple Clipping Path', description: 'Straight and gentle curves — smartphones, gift boxes, bottles, books.', priceHint: '$0.25/img' },
        { title: 'Medium Clipping Path', description: 'Compound curves and holes — footwear, handbags, apparel, chairs.', priceHint: '$0.50/img' },
        { title: 'Complex Clipping Path', description: 'Multiple inner cutouts — fine jewelry, floral bouquets, technical gear.', priceHint: '$3.00/img' },
        { title: 'Super Complex Clipping', description: 'Dozens of intricate openings — bicycle spokes, chandeliers, filigree jewelry.', priceHint: '$8.00/img' },
        { title: 'Multi-Path Isolation', description: 'Separate named paths per component for independent color grading.', priceHint: 'Custom' },
        { title: 'Alpha / Channel Masking', description: 'Soft translucent edges — model hair, faux fur, sheer fabrics, foliage.', priceHint: '$6.00/img' },
      ],
      comparisonTiers: [
        { name: 'Simple', price: '$0.25', description: 'Basic geometric edges with no inner holes.', examples: 'Phones, boxes, cosmetic jars, bottles' },
        { name: 'Medium', price: '$0.50', description: 'Multiple curves or 1–3 interior holes.', examples: 'Shoes, handbags, apparel, furniture' },
        { name: 'Complex', price: '$3.00', description: 'Detailed edges with multiple closed paths.', examples: 'Jewelry, machinery, bouquets' },
        { name: 'Super Complex', price: '$8.00', description: 'Dense intricate structures & micro-cutouts.', examples: 'Bicycles, intricate chains, filigree' },
        { name: 'Alpha Masking', price: '$6.00', description: 'Channel-based pixel feathering for soft edges.', examples: 'Flyaway hair, fur coats, trees, glass' },
      ],
      seo: {
        metaTitle: 'Hand-Drawn Clipping Path & Background Removal from $0.25 | Digi5 Studios',
        metaDescription: '100% manual Photoshop clipping paths and alpha channel masking. Simple to super complex cutouts delivered in 24 hours.',
      },
    },
    {
      categoryId: categoryMap['fashion-portrait']._id,
      title: 'Fashion & Portrait Editing',
      slug: 'fashion-and-portrait-editing',
      navLabel: 'Fashion and Portrait Editing',
      badge: 'HIGH-END EDITORIAL',
      startingPrice: '0.50',
      priceRangeLabel: 'From $0.50/Image',
      shortDescription:
        'Frequency-separation skin retouching, natural pore preservation, flyaway hair cleanup, eye brightening, and editorial color grading.',
      heroHeadline: 'Fashion & Portrait Retouching from',
      heroHighlight: '$0.50/Image',
      heroSubtitle:
        'Magazine-grade skin, beauty, and lookbook retouching that respects natural texture — never plastic, over-smoothed, or AI-distorted.',
      heroBullets: [
        'Frequency separation & dodge-and-burn skin work',
        'Hair stray cleanup, teeth whitening & eye clarity',
        'Consistent editorial color grading across campaign sets',
      ],
      beforeImage: '/images/showcase/fashion-before.jpg',
      afterImage: '/images/showcase/fashion-after.jpg',
      sliderCaption: 'Natural skin texture preserved with balanced warmth and editorial contrast',
      showInlineTrialForm: false,
      showOnHomepage: true,
      sortOrder: 6,
      includedServices: [
        { title: 'Skin Retouching', description: 'Blemish cleanup, even skin tones, and micro dodge-and-burn preserving natural pores.', priceHint: '$2.00/img' },
        { title: 'Eye & Makeup Refinement', description: 'Subtle catchlight brightening, vein removal, and makeup symmetry polish.', priceHint: 'Included in beauty' },
        { title: 'Body & Garment Sculpting', description: 'Refined posture and tailored clothing drape with realistic proportions.', priceHint: '$3.00/img' },
        { title: 'Hair Cleanup', description: 'Tame stray flyaways, fill gaps, and enhance natural luster.', priceHint: 'Included in beauty' },
        { title: 'Teeth Whitening', description: 'Natural enamel brightening without artificial stark-white clipping.', priceHint: 'Included in portrait' },
        { title: 'Color & Density Correction', description: 'Harmonize lighting, skin tones, and backdrop tint across entire lookbooks.', priceHint: '$0.50/img' },
      ],
      seo: {
        metaTitle: 'Fashion & Portrait Photo Retouching Services from $0.50 | Digi5 Studios',
        metaDescription: 'High-end fashion, lookbook, and beauty retouching by experienced human editors. Frequency separation skin work and consistent color grading.',
      },
    },
    {
      categoryId: categoryMap['real-estate']._id,
      title: 'Real Estate Photo Editing',
      slug: 'real-estate-photo-editing',
      navLabel: 'Real Estate Photo Editing',
      badge: 'NEXT-MORNING DELIVERY',
      startingPrice: '1.00',
      priceRangeLabel: 'From $1.00/Image',
      shortDescription:
        'Multi-exposure HDR blending, vivid blue or twilight sky swaps, vertical perspective straightening, and clutter removal for listings.',
      heroHeadline: 'Real Estate Photo Editing from',
      heroHighlight: '$1.00/Image',
      heroSubtitle:
        'Help properties sell faster with luminous, true-color interiors, crisp window pulls, and inviting exteriors delivered overnight.',
      heroBullets: [
        'Natural multi-bracket HDR blending & window pulls',
        'Day-to-dusk twilight conversions & blue sky replacements',
        'Vertical line straightening, lawn enhancement & cord removal',
      ],
      beforeImage: '/images/showcase/real-estate-before.jpg',
      afterImage: '/images/showcase/real-estate-after.jpg',
      sliderCaption: 'Balanced HDR illumination, crisp window pull & vivid twilight atmosphere',
      showInlineTrialForm: false,
      showOnHomepage: true,
      sortOrder: 7,
      includedServices: [
        { title: 'Color & Exposure Correction', description: 'Eliminate yellow tungsten casts and balance natural daylight across rooms.', priceHint: '$1.00/img' },
        { title: 'Perspective & Lens Correction', description: 'Straighten vertical walls, doorframes, and wide-angle barrel distortion.', priceHint: '$1.00/img' },
        { title: 'HDR Blending', description: 'Fuse bracketed exposures for crisp interior shadows and clear exterior views.', priceHint: '$2.00/img' },
        { title: 'Sky Replacement & Twilight', description: 'Swap overcast skies for clear blue or warm architectural twilight.', priceHint: '$1.00/img' },
        { title: 'Distraction & Object Removal', description: 'Erase cables, trash bins, vehicles, reflections, and photographer gear.', priceHint: '$3.00/img' },
        { title: 'TV Screen & Fireplace Glow', description: 'Add subtle warm fireplace flames and clean screen graphics naturally.', priceHint: 'On request' },
      ],
      seo: {
        metaTitle: 'Real Estate Photo Editing, HDR Blending & Sky Replacement from $1.00 | Digi5 Studios',
        metaDescription: 'Professional real estate image editing for photographers and brokerages. HDR blending, perspective fixes, sky replacement & object removal in 24 hours.',
      },
    },
    {
      categoryId: categoryMap['creative-compositing']._id,
      title: 'Creative Compositing & Luxury Retouching',
      slug: 'creative-compositing',
      navLabel: 'Creative Compositing',
      badge: 'HERO CAMPAIGN QUALITY',
      startingPrice: '5.00',
      priceRangeLabel: 'From $5.00/Image',
      shortDescription:
        'Multi-plate advertising composites, high-end luxury jewelry & watch focus stacking, liquid splash cleanup, and bespoke key visuals.',
      heroHeadline: 'Creative Compositing & Luxury Retouching from',
      heroHighlight: '$5.00/Image',
      heroSubtitle:
        'Bespoke Photoshop craft for flagship campaigns, luxury jewelry, cosmetics, and agency print deliverables.',
      heroBullets: [
        'Focus-stacked jewelry & watch retouching with realistic specular highlights',
        'Multi-shot scene compositing with matched lighting & perspective',
        'CMYK print-ready 16-bit layered PSD deliverables',
      ],
      beforeImage: '/images/showcase/clipping-before.jpg',
      afterImage: '/images/showcase/clipping-after.jpg',
      sliderCaption: 'Luxury macro jewelry polish, stone brilliance & spotless metallic reflections',
      showInlineTrialForm: false,
      showOnHomepage: false,
      sortOrder: 8,
      includedServices: [
        { title: 'Luxury Jewelry & Watch Polish', description: 'Metal smoothing, facet sharpening, gemstone fire enhancement, and dust elimination.', priceHint: 'From $5.00/img' },
        { title: 'Multi-Plate Ad Compositing', description: 'Blend models, products, and environments with unified lighting and shadows.', priceHint: 'From $12.00/img' },
        { title: 'Cosmetics & Glass Retouching', description: 'Clean liquid lines, gradients, foil stamping, and controlled specular reflections.', priceHint: 'From $5.00/img' },
        { title: 'Print-Ready CMYK Mastering', description: 'Delivered in layered 16-bit PSD/TIFF calibrated to FOGRA or GRACoL profiles.', priceHint: 'Included' },
      ],
      seo: {
        metaTitle: 'Creative Compositing & High-End Luxury Retouching | Digi5 Studios',
        metaDescription: 'Campaign-grade creative compositing, luxury jewelry retouching, and layered PSD post-production by senior retouchers.',
      },
    },
  ];

  const serviceMap = {};
  for (const svc of servicesData) {
    const doc = await Service.findOneAndUpdate(
      { slug: svc.slug },
      { $set: svc },
      { upsert: true, new: true }
    );
    serviceMap[svc.slug] = doc;
  }
  console.log('Seeded Services (8 detail pages)');

  // 5. Pricing Items (All 22 Digi5 Order Builder items + 2 Creative Compositing items = 24)
  const pricingData = [
    // Product Photo Editing and enhancement (7)
    { categorySlug: 'product-photo-editing', serviceSlug: 'product-photo-editing-and-enhancement', name: 'Color correction', slug: 'color-correction', description: 'White balance, exposure, contrast fixes', unitPrice: '0.20', sortOrder: 1 },
    { categorySlug: 'product-photo-editing', serviceSlug: 'product-photo-editing-and-enhancement', name: 'Dust removal', slug: 'dust-removal', description: 'Remove particles, lint, soot from studio shots', unitPrice: '0.30', sortOrder: 2 },
    { categorySlug: 'product-photo-editing', serviceSlug: 'product-photo-editing-and-enhancement', name: 'Distraction removal', slug: 'product-distraction-removal', description: 'Remove unwanted objects, clean backgrounds', unitPrice: '0.50', sortOrder: 3 },
    { categorySlug: 'product-photo-editing', serviceSlug: 'product-photo-editing-and-enhancement', name: 'Shadow & reflection', slug: 'shadow-reflection', description: 'Add natural shadows, reflections, depth', unitPrice: '0.30', sortOrder: 4 },
    { categorySlug: 'product-photo-editing', serviceSlug: 'apparel-image-editing', name: 'Hollowman / ghost mannequin', slug: 'hollowman-ghost-mannequin', description: 'Remove mannequin, preserve 3D garment shape', unitPrice: '2.00', sortOrder: 5 },
    { categorySlug: 'product-photo-editing', serviceSlug: 'apparel-image-editing', name: 'Apparel alignment', slug: 'apparel-alignment', description: 'Fix garment distortion, wrinkles, fit issues', unitPrice: '1.00', sortOrder: 6 },
    { categorySlug: 'product-photo-editing', serviceSlug: 'product-photo-editing-and-enhancement', name: 'Recoloring', slug: 'recoloring', description: 'Change product colors for variant displays', unitPrice: '0.50', sortOrder: 7 },

    // Automotive Photo Editing Services (3)
    { categorySlug: 'automotive-photo-editing', serviceSlug: 'automotive-photo-editing-services', name: 'Normal cut', slug: 'automotive-normal-cut', description: 'Background swap, retain original road + shadows', unitPrice: '0.30', sortOrder: 8 },
    { categorySlug: 'automotive-photo-editing', serviceSlug: 'automotive-photo-editing-services', name: 'Complete cut', slug: 'automotive-complete-cut', description: 'Full background + road replacement with new shadows', unitPrice: '0.60', sortOrder: 9 },
    { categorySlug: 'automotive-photo-editing', serviceSlug: 'automotive-photo-editing-services', name: 'Tint removal', slug: 'automotive-tint-removal', description: 'Remove window tint for clear, compliant vehicle imagery', unitPrice: '0.30', sortOrder: 10 },

    // Clipping Path and background removal (5)
    { categorySlug: 'clipping-path', serviceSlug: 'clipping-path-and-background-removal', name: 'Simple clipping path', slug: 'simple-clipping-path', description: 'Basic shapes - Phones, Gift Boxes, small bottles', unitPrice: '0.25', sortOrder: 11 },
    { categorySlug: 'clipping-path', serviceSlug: 'clipping-path-and-background-removal', name: 'Medium clipping path', slug: 'medium-clipping-path', description: 'Furniture, shoes, Apparels, Bags', unitPrice: '0.50', sortOrder: 12 },
    { categorySlug: 'clipping-path', serviceSlug: 'clipping-path-and-background-removal', name: 'Complex clipping path', slug: 'complex-clipping-path', description: 'Jewelry, machinery, flower bouquet', unitPrice: '3.00', sortOrder: 13 },
    { categorySlug: 'clipping-path', serviceSlug: 'clipping-path-and-background-removal', name: 'Super complex clipping', slug: 'super-complex-clipping', description: 'Intricate jewelry, cycles and bikes, complex machines', unitPrice: '8.00', sortOrder: 14 },
    { categorySlug: 'clipping-path', serviceSlug: 'clipping-path-and-background-removal', name: 'Alpha / channel masking', slug: 'alpha-channel-masking', description: 'Hair, fur, trees', unitPrice: '6.00', sortOrder: 15 },

    // Fashion and Portrait Editing (3)
    { categorySlug: 'fashion-portrait', serviceSlug: 'fashion-and-portrait-editing', name: 'Portrait retouching', slug: 'portrait-retouching', description: 'Blemish removal, pore softening, natural skin tone balancing', unitPrice: '2.00', sortOrder: 16 },
    { categorySlug: 'fashion-portrait', serviceSlug: 'fashion-and-portrait-editing', name: 'Full beauty retouching', slug: 'full-beauty-retouching', description: 'Skin + eyes + hair + body sculpting - complete editorial package', unitPrice: '3.00', sortOrder: 17 },
    { categorySlug: 'fashion-portrait', serviceSlug: 'fashion-and-portrait-editing', name: 'Color & density correction', slug: 'fashion-color-density', description: 'Skin tone matching, background harmonization, exposure balancing', unitPrice: '0.50', sortOrder: 18 },

    // Real Estate Photo Editing (4)
    { categorySlug: 'real-estate', serviceSlug: 'real-estate-photo-editing', name: 'Basic real estate editing', slug: 'basic-real-estate-editing', description: 'Color correction, exposure, perspective fix', unitPrice: '1.00', sortOrder: 19 },
    { categorySlug: 'real-estate', serviceSlug: 'real-estate-photo-editing', name: 'Distraction removal', slug: 'real-estate-distraction-removal', description: 'Remove objects, wires, vehicles, people from property shots', unitPrice: '3.00', sortOrder: 20 },
    { categorySlug: 'real-estate', serviceSlug: 'real-estate-photo-editing', name: 'Sky replacement', slug: 'sky-replacement', description: 'Replace dull skies with vivid blue or twilight gradients', unitPrice: '1.00', sortOrder: 21 },
    { categorySlug: 'real-estate', serviceSlug: 'real-estate-photo-editing', name: 'HDR blending', slug: 'hdr-blending', description: 'Multi-exposure blend for even illumination across every room', unitPrice: '2.00', sortOrder: 22 },

    // Creative Compositing (2)
    { categorySlug: 'creative-compositing', serviceSlug: 'creative-compositing', name: 'High-end jewelry & luxury polish', slug: 'luxury-jewelry-polish', description: 'Macro metal smoothing, stone brilliance & reflection mastery', unitPrice: '5.00', sortOrder: 23 },
    { categorySlug: 'creative-compositing', serviceSlug: 'creative-compositing', name: 'Creative campaign compositing', slug: 'creative-campaign-compositing', description: 'Multi-plate advertising composite with matched lighting & layered PSD', unitPrice: '12.00', sortOrder: 24 },
  ];

  const pricingMap = {};
  for (const p of pricingData) {
    const doc = await Pricing.findOneAndUpdate(
      { slug: p.slug },
      {
        $set: {
          categoryId: categoryMap[p.categorySlug]._id,
          serviceId: serviceMap[p.serviceSlug]?._id || null,
          name: p.name,
          slug: p.slug,
          description: p.description,
          unitPrice: p.unitPrice,
          unitLabel: '/ image',
          defaultQuantity: 10,
          sortOrder: p.sortOrder,
          isActive: true,
        },
      },
      { upsert: true, new: true }
    );
    pricingMap[p.slug] = doc;
  }
  console.log('Seeded Pricing (24 items)');

  // 6. Testimonials
  const testimonialsData = [
    {
      authorName: 'Sabrina Iezza',
      role: 'E-Commerce Creative Producer',
      company: 'Fashion Apparel Studio',
      country: 'United States',
      rating: 5,
      quote:
        'Digi5 Studios has been our trusted post-production partner for seasonal drops. Their ghost mannequin work and color consistency save our studio days on every collection launch.',
      platform: 'Trustpilot',
      featured: true,
      sortOrder: 1,
    },
    {
      authorName: 'Luke Ayling',
      role: 'Head of Studio Operations',
      company: 'UK Retail Group',
      country: 'United Kingdom',
      rating: 5,
      quote:
        'Consistent 24-hour turnaround even during peak holiday volumes. Our dedicated account manager understands our style guide inside out and first-pass approval stays above 98%.',
      platform: 'Trustpilot',
      featured: true,
      sortOrder: 2,
    },
    {
      authorName: 'Fabio De Stefano',
      role: 'Commercial Fashion Photographer',
      company: 'De Stefano Studio',
      country: 'Italy',
      rating: 5,
      quote:
        'Natural skin retouching that respects editorial lighting and texture. Sending high-resolution RAWs and getting clean, publication-ready PSDs back the next morning transformed my workflow.',
      platform: 'Trustpilot',
      featured: true,
      sortOrder: 3,
    },
    {
      authorName: 'Marcus Vance',
      role: 'Digital Merchandising Director',
      company: 'Apex Auto Group',
      country: 'United States',
      rating: 5,
      quote:
        'We process over 1,800 dealership vehicle images every week with Complete Cut showroom swaps. Listings go live faster and our online showroom looks completely unified.',
      platform: 'Trustpilot',
      featured: false,
      sortOrder: 4,
    },
  ];

  if ((await Testimonial.countDocuments()) === 0) {
    await Testimonial.insertMany(testimonialsData);
  }
  console.log('Seeded Testimonials');

  // 7. FAQs (22 comprehensive FAQs across all 6 categories + FreeTrial)
  const faqsData = [
    // General
    { category: 'General', question: 'How long has Digi5 Studios been operating?', answer: 'A&M Digi5 Studios Pvt Ltd was founded in 2009 in New Delhi, India. Over 17+ years we have grown to 250+ specialist editors processing 100,000+ images monthly for clients across 20+ countries.', sortOrder: 1 },
    { category: 'General', question: 'Are my images edited by humans or AI tools?', answer: 'Every image is edited and quality-checked by trained human retouchers in Adobe Photoshop. While we use smart automation for file routing and batch renaming, creative cutouts, color matching, and skin work are 100% human-verified.', sortOrder: 2 },
    { category: 'General', question: 'Do you sign Non-Disclosure Agreements (NDAs)?', answer: 'Yes. Every client relationship is NDA-protected on request. We never publish, resell, or train external models on unreleased product or campaign imagery.', sortOrder: 3 },
    { category: 'General', question: 'What industries do you specialize in?', answer: 'We serve e-commerce brands, fashion & apparel houses, footwear retailers, automotive dealerships, real estate photographers, luxury jewelry makers, and creative advertising agencies.', sortOrder: 4 },

    // Pricing
    { category: 'Pricing', question: 'How is photo editing priced?', answer: 'Transparent per-image pricing in USD starting at $0.20/image for color correction, $0.25 for simple clipping paths, $0.30 for automotive normal cuts, $1.00 for real estate editing, and $2.00 for ghost mannequin. No monthly subscription is required.', sortOrder: 5 },
    { category: 'Pricing', question: 'Do you offer volume discounts or monthly retainers?', answer: 'Yes. High-volume e-commerce studios and dealerships sending 1,000+ images/month receive tiered bulk rates, dedicated editors, and custom SLA retainers.', sortOrder: 6 },
    { category: 'Pricing', question: 'Are cropping, resizing, and format conversions charged extra?', answer: 'No. Standard cropping, alignment, resizing to marketplace specs (Amazon, Shopify, eBay), sRGB/CMYK conversion, DPI adjustments, and JPG/PNG/TIFF/PSD delivery are included free with every order.', sortOrder: 7 },
    { category: 'Pricing', question: 'What payment methods do you accept?', answer: 'We accept major credit/debit cards, PayPal, Wise, and corporate wire/ACH invoicing for regular monthly accounts.', sortOrder: 8 },

    // Process
    { category: 'Process', question: 'What is your standard turnaround time?', answer: 'Standard delivery is 24 hours from file receipt. Express 6-hour and 12-hour turnarounds are available for urgent campaigns and daily dealership uploads.', sortOrder: 9 },
    { category: 'Process', question: 'How do I send and receive large batches of images?', answer: 'Upload directly on our website, paste Google Drive, Dropbox, WeTransfer, or OneDrive links, or request a dedicated private SFTP/FTP server for automated daily transfers.', sortOrder: 10 },
    { category: 'Process', question: 'Will I have a dedicated project manager?', answer: 'Yes. Ongoing clients are assigned a dedicated project manager and backup lead who maintain your brand style guide so every batch looks identical.', sortOrder: 11 },
    { category: 'Process', question: 'What are your customer support hours?', answer: 'Our production floor runs 24/6. Orders sent between 7:00 AM and 10:00 PM IST receive a confirmation within 2 hours; outside those hours within 6–8 hours.', sortOrder: 12 },

    // Quality
    { category: 'Quality', question: 'How do you guarantee consistent quality across thousands of images?', answer: 'Every batch runs through a 3-stage pipeline: Specialist Edit → Senior QC Audit → Final Spec Verification (dimensions, color profile, naming, edge zoom at 200%).', sortOrder: 13 },
    { category: 'Quality', question: 'What if an image needs revisions?', answer: 'Revisions are 100% free and prioritized immediately until the output matches your brief and style guide.', sortOrder: 14 },
    { category: 'Quality', question: 'How do you preserve natural skin and fabric texture?', answer: 'Our fashion and apparel retouchers use non-destructive frequency separation and dodge-and-burn techniques so skin pores and fabric weaves stay sharp and authentic.', sortOrder: 15 },

    // Technical
    { category: 'Technical', question: 'Which input and output file formats do you support?', answer: 'We accept RAW (CR2, NEF, ARW, DNG), TIFF, PSD, PNG, JPG, and WEBP. We deliver in JPG, transparent PNG, layered PSD, TIFF, or multi-format sets simultaneously.', sortOrder: 16 },
    { category: 'Technical', question: 'Can you match Amazon, Shopify, and Zalando image guidelines?', answer: 'Yes. We maintain presets for Amazon (2000×2000px #FFFFFF), Shopify (2048×2048px), eBay (1600×1600px), and print-ready 300 DPI CMYK catalogs.', sortOrder: 17 },
    { category: 'Technical', question: 'How long are my files stored on your servers?', answer: 'Completed files remain available for 30 days by default for easy re-download, or can be purged immediately upon delivery under strict NDA protocols.', sortOrder: 18 },

    // Services
    { category: 'Services', question: 'What is the difference between Automotive Normal Cut and Complete Cut?', answer: 'Normal Cut ($0.30) replaces the background behind the vehicle while keeping the real pavement and under-car shadow. Complete Cut ($0.60) places the entire vehicle onto a custom studio floor and branded wall with realistic generated shadows.', sortOrder: 19 },
    { category: 'Services', question: 'Can you handle 3D ghost mannequin edits if we only shot on a mannequin?', answer: 'For the cleanest hollowman effect, send one shot on the mannequin plus a quick inside-collar/neck-label photo. If an inner shot is missing, our editors can digitally reconstruct the interior lining.', sortOrder: 20 },

    // FreeTrial
    { category: 'FreeTrial', question: 'How does the Free Trial work — is a credit card required?', answer: 'No credit card and no obligation. Upload up to 3 sample images (or paste a Google Drive/Dropbox link) with your instructions, and we return retouched samples within 24 hours.', sortOrder: 21 },
    { category: 'FreeTrial', question: 'Can I send complex files like vehicles, jewelry, or ghost mannequin for my free trial?', answer: 'Absolutely. We encourage you to send your trickiest real-world production files so you can evaluate our precision before committing to a paid order.', sortOrder: 22 },
  ];

  if ((await Faq.countDocuments()) === 0) {
    await Faq.insertMany(faqsData);
  }
  console.log('Seeded FAQs (22 items)');

  // 8. CaseStudies (4 flagship Digi5 clients)
  const caseStudiesData = [
    {
      clientName: 'Kurt Geiger',
      slug: 'kurt-geiger',
      industry: 'Luxury Footwear & Accessories',
      country: 'United Kingdom',
      headline: 'Scaling luxury footwear post-production to 6,000 images/month at 98% first-pass approval',
      summary:
        'Iconic London footwear & accessories house needed rapid seasonal catalog editing across e-commerce and lookbook shoots without compromising fine leather and hardware reflections.',
      challenge:
        'Rapid seasonal drops produced 3,000 to 6,000 raw studio frames monthly. Previous vendors struggled with metallic buckle reflections, suede texture retention, and strict 48-hour go-live windows.',
      solution:
        'Digi5 assembled a dedicated 14-editor footwear pod with calibrated color profiles, standardized natural contact shadow templates, and a two-tier QC checklist tailored to Kurt Geiger brand guidelines.',
      results: [
        '3,000–6,000 luxury product images delivered reliably every month',
        '98% first-pass approval rate across multi-angle footwear & handbag SKUs',
        '48-hour seasonal launch SLA met 100% across peak Q4 trading',
      ],
      metrics: [
        { label: 'Monthly Volume', value: '3K–6K' },
        { label: 'Turnaround SLA', value: '48 hrs' },
        { label: 'First-Pass Approval', value: '98%' },
      ],
      quote:
        'Having a dedicated pod that knows our shadow density and leather color standards cut our time-to-site in half.',
      quoteAuthor: 'Studio Production Lead, Footwear E-Commerce',
      beforeImage: '/images/showcase/ecommerce-before.jpg',
      afterImage: '/images/showcase/ecommerce-after.jpg',
      sortOrder: 1,
    },
    {
      clientName: 'Sunsets Inc',
      slug: 'sunsets-inc',
      industry: 'Swimwear & Apparel',
      country: 'United States',
      headline: 'Consistent color matching & on-model lookbook retouching across vibrant swimwear lines',
      summary:
        'California swimwear brand required true-to-fabric color fidelity across patterned prints and natural editorial skin retouching for multi-channel retail catalogs.',
      challenge:
        'Neon and pastel swimwear dyes shifted under mixed studio strobes, causing costly customer returns when online images did not match physical garments.',
      solution:
        'We built a Pantone-referenced color calibration workflow paired with non-destructive skin and garment smoothing, ensuring every print matched physical fabric swatches.',
      results: [
        'Zero color-mismatch rejections from wholesale retail buyers',
        '24-hour turnaround for full seasonal lookbook and SKU batches',
        '32% reduction in post-production overhead compared to freelance retouchers',
      ],
      metrics: [
        { label: 'Turnaround', value: '24 hrs' },
        { label: 'Color Accuracy', value: '99.5%' },
        { label: 'Cost Savings', value: '32%' },
      ],
      quote:
        'Every floral print and solid colorway matches our physical samples down to the stitch.',
      quoteAuthor: 'Brand Director, Sunsets Inc',
      beforeImage: '/images/showcase/fashion-before.jpg',
      afterImage: '/images/showcase/fashion-after.jpg',
      sortOrder: 2,
    },
    {
      clientName: 'Fabio De Stefano',
      slug: 'fabio-de-stefano',
      industry: 'Editorial Fashion Photography',
      country: 'Italy',
      headline: 'Overnight RAW-to-editorial retouching for high-fashion studio campaigns',
      summary:
        'Milan-based fashion photographer partnered with Digi5 to offload high-volume beauty, skin, and garment cleanup while maintaining signature editorial grading.',
      challenge:
        'Tight client delivery windows left no time for 10+ hours of manual dodge-and-burn and stray hair cleanup after full-day location shoots.',
      solution:
        'Dedicated senior beauty retouchers integrated directly with his Capture One & layered PSD workflow, preserving natural pore texture and custom tonal curves.',
      results: [
        '15+ hours saved per commercial campaign shoot',
        '100% layered 16-bit PSD delivery ready for magazine print and digital',
        'Long-term multi-year collaboration across European fashion seasons',
      ],
      metrics: [
        { label: 'Hours Saved / Shoot', value: '15+ hrs' },
        { label: 'Delivery Format', value: '16-bit PSD' },
        { label: 'Retention', value: '100%' },
      ],
      quote:
        'Digi5 delivers natural editorial skin and lighting fidelity that respects my creative direction.',
      quoteAuthor: 'Fabio De Stefano, Commercial Photographer',
      beforeImage: '/images/showcase/hero-before.jpg',
      afterImage: '/images/showcase/hero-after.jpg',
      sortOrder: 3,
    },
    {
      clientName: 'Ranch Creative',
      slug: 'ranch-creative',
      industry: 'Creative & Commercial Agency',
      country: 'United States',
      headline: 'Embedded high-volume retouching across sports, food & consumer product campaigns',
      summary:
        'Full-service creative agency integrated Digi5 directly into its multi-vertical commercial production pipeline.',
      challenge:
        'Simultaneous client shoots across sports gear, culinary packaging, and consumer goods created unpredictable spikes from 200 to 5,000 images overnight.',
      solution:
        'Flexible on-demand capacity backed by a shared FTP pipeline and dedicated account coordinator allowed Ranch Creative to scale instantly without hiring fixed overhead.',
      results: [
        'Seamless overnight scaling for multi-brand commercial campaigns',
        'Unified clipping, compositing, and color grading under one roof',
        'Faster client sign-off cycles with structured revision tracking',
      ],
      metrics: [
        { label: 'Peak Daily Burst', value: '2,500+' },
        { label: 'Verticals Covered', value: 'Sports, Food, CPG' },
        { label: 'On-Time Delivery', value: '99.7%' },
      ],
      quote:
        'Digi5 feels like an extension of our in-house art department — reliable across every category we shoot.',
      quoteAuthor: 'Executive Producer, Ranch Creative',
      beforeImage: '/images/showcase/clipping-before.jpg',
      afterImage: '/images/showcase/clipping-after.jpg',
      sortOrder: 4,
    },
  ];

  for (const cs of caseStudiesData) {
    await CaseStudy.findOneAndUpdate({ slug: cs.slug }, { $set: cs }, { upsert: true, new: true });
  }
  console.log('Seeded CaseStudies (4 items)');

  // 9. BlogPosts (6 articles)
  const blogData = [
    {
      title: 'Human vs. AI Photo Editing: Why Commercial Brands Still Rely on Specialist Retouchers',
      slug: 'human-vs-ai-photo-editing-commercial-brands',
      excerpt:
        'Automated AI background removers look fast on simple shapes, but fail on jewelry, hair, glass, and color-critical fashion. Here is the data from 100,000+ monthly edits.',
      content: `AI photo editing tools have transformed consumer snapshots, yet high-growth e-commerce brands quickly discover a hidden cost: rework. Across complex commercial photography—such as fine jewelry, semi-transparent fabrics, shiny automotive paint, and multi-garment ghost mannequin shots—automated tools average only 71% to 84% first-pass accuracy.\n\n### Where AI Cutouts Break Down\n1. **Reflective & Transparent Edges**: Glassware, metallic watches, and car windshields confuse automated segmentation masks, leaving jagged halos or missing details.\n2. **Color Consistency Across SKUs**: AI auto-enhancement shifts white balance unpredictably from frame to frame, making the same navy blazer look different across product angles.\n3. **Brand Guidelines & Symmetry**: Marketplace standards on Amazon, Zalando, and Shopify require exact margins, shadow density, and garment proportions.\n\n### The Hybrid Human-Verified Advantage\nAt Digi5 Studios, we combine smart workflow automation (file ingestion, naming, spec verification) with 100% human Photoshop craft and 3-stage QC. The result is 99.8% first-pass approval at prices starting from $0.20 per image—often cheaper than the internal staff hours spent fixing AI errors.`,
      category: 'Industry Insights',
      tags: ['AI vs Human', 'E-Commerce', 'Quality Control'],
      coverImage: '/images/showcase/hero-after.jpg',
      authorName: 'Digi5 Editorial Team',
      readingTimeMinutes: 5,
      status: 'published',
      publishedAt: new Date('2026-11-15'),
    },
    {
      title: 'The Complete Ghost Mannequin Photography & Post-Production Guide for Apparel Brands',
      slug: 'ghost-mannequin-photography-post-production-guide',
      excerpt:
        'Learn how to shoot neck-joint inserts, control studio lighting, and deliver clean 3D hollowman apparel images that increase fashion conversion rates.',
      content: `Ghost mannequin (hollowman) photography gives online shoppers a lifelike 3D sense of fit and garment structure without the distraction of a plastic dummy or the expense of booking models for every SKU.\n\n### How to Shoot for Seamless Ghost Mannequin Editing\n1. **Use a Matte Removable-Piece Mannequin**: Detachable neck and chest pieces reduce masking friction.\n2. **Capture the Interior Collar Insert**: Immediately after shooting the front of the garment, invert it on a foam board or mannequin to shoot the inner neck label under identical lighting.\n3. **Maintain Consistent Camera Distance & Focal Length**: Keep tripod height locked across the collection so hems and shoulders align effortlessly.\n\n### What Happens in Post-Production\nOur apparel specialists hand-draw precision paths, composite the inner collar with realistic interior shading, smooth distracting wrinkles while keeping fabric weave intact, and align sleeves symmetrically—delivered within 24 hours at $2.00/image.`,
      category: 'Apparel & Fashion',
      tags: ['Ghost Mannequin', 'Apparel', 'Fashion E-Commerce'],
      coverImage: '/images/showcase/ghost-mannequin-after.jpg',
      authorName: 'Ananya Verma',
      readingTimeMinutes: 6,
      status: 'published',
      publishedAt: new Date('2026-11-02'),
    },
    {
      title: 'Amazon, Shopify & eBay Product Image Specifications Checklist (2026 Edition)',
      slug: 'amazon-shopify-ebay-product-image-specifications',
      excerpt:
        'Avoid listing suppression and boost zoom-in clarity with exact pixel dimensions, #FFFFFF background rules, margin ratios, and sRGB color profile standards.',
      content: `Every major marketplace enforces strict visual compliance rules—and poor image geometry directly suppresses click-through rates.\n\n### Core Marketplace Requirements\n- **Amazon Main Image**: Pure white background (#FFFFFF), minimum 1600px (recommended 2000×2000px) to activate hover zoom, product filling 85% of the frame, sRGB color space.\n- **Shopify Storefronts**: 2048×2048px square aspect ratio for crisp retina product grids and unified collection rows.\n- **eBay Listings**: 1600×1600px minimum, clean backdrop, zero promotional text overlays.\n\n### Included Free on Every Digi5 Order\nWhen you configure your order on our Pricing & Order Builder, cropping, alignment, preset marketplace resizing, sRGB conversion, and DPI calibration are included at zero additional charge.`,
      category: 'E-Commerce',
      tags: ['Amazon', 'Shopify', 'Product Photography'],
      coverImage: '/images/showcase/ecommerce-after.jpg',
      authorName: 'Digi5 Editorial Team',
      readingTimeMinutes: 4,
      status: 'published',
      publishedAt: new Date('2026-10-18'),
    },
    {
      title: 'Automotive Dealership Merchandising: Normal Cut vs. Complete Cut Showroom Swaps',
      slug: 'automotive-normal-cut-vs-complete-cut-showroom',
      excerpt:
        'How auto dealerships turn cluttered outdoor lot photos into spotless branded showrooms that increase VDP engagement and test-drive leads.',
      content: `Car shoppers browse dozens of vehicle detail pages (VDPs) before ever calling a dealership. Cluttered parking lots, power lines, and harsh shadows immediately erode buyer trust.\n\n### Normal Cut ($0.30/image)\nRetains the authentic ground and natural shadow directly beneath the tires while cleanly replacing everything behind the vehicle with a studio wall or neutral backdrop. Best for rapid daily lot turnaround.\n\n### Complete Cut ($0.60/image)\nExtracts the vehicle completely and places it inside a custom-branded architectural showroom with calibrated floor reflections and soft contact shadows. Ideal for flagship websites and multi-location dealership consistency.\n\nPair either option with Window Tint Removal ($0.30/image) and custom dealership license plate inserts for maximum polish.`,
      category: 'Automotive',
      tags: ['Automotive', 'Dealerships', 'Background Replacement'],
      coverImage: '/images/showcase/automotive-after.jpg',
      authorName: 'Vikram Singh',
      readingTimeMinutes: 5,
      status: 'published',
      publishedAt: new Date('2026-09-28'),
    },
    {
      title: 'Real Estate HDR Blending & Day-to-Dusk Conversions That Close Listings Faster',
      slug: 'real-estate-hdr-blending-day-to-dusk-guide',
      excerpt:
        'Why balanced window pulls, straightened verticals, and warm architectural twilight edits outperform unedited bracketed shots on MLS portals.',
      content: `On real estate portals, buyers decide whether to click a listing in under two seconds. Blown-out windows, dark corners, and dreary grey skies cost agents showings.\n\n### Four High-Impact Edits for Property Photographers\n1. **Multi-Exposure HDR Blending ($2.00)**: Combines ambient room lighting with properly exposed exterior window views.\n2. **Perspective & Vertical Alignment ($1.00)**: Eliminates tilting walls caused by ultra-wide lenses.\n3. **Blue Sky & Twilight Swaps ($1.00)**: Turns overcast afternoons into inviting dusk hero shots.\n4. **Distraction Removal ($3.00)**: Removes stray hoses, trash cans, cords, and parked cars cleanly.`,
      category: 'Real Estate',
      tags: ['Real Estate', 'HDR Blending', 'Twilight'],
      coverImage: '/images/showcase/real-estate-after.jpg',
      authorName: 'Meera Nair',
      readingTimeMinutes: 4,
      status: 'published',
      publishedAt: new Date('2026-09-10'),
    },
    {
      title: 'How to Outsource High-Volume Photo Editing Without Losing Brand Consistency',
      slug: 'outsource-high-volume-photo-editing-brand-consistency',
      excerpt:
        'A practical playbook for studio managers moving from ad-hoc freelancers to a 24-hour managed post-production pod.',
      content: `Scaling from 500 images a month to 15,000+ exposes every bottleneck in an in-house retouching team. Freelancers drop off during peak seasons, and inconsistent lighting edits fracture brand identity.\n\n### Building a Repeatable Outsourcing Pipeline\n1. **Start With a 3-Image Free Trial**: Test your hardest product angles before committing budget.\n2. **Document a Visual Style Guide**: Define shadow opacity, crop margins, hex backgrounds, and color space once.\n3. **Standardize Naming & Folder Routing**: Use automated SFTP or cloud folder structures tied to SKU IDs.\n4. **Track First-Pass Approval Rates**: Demand transparent 3-tier QC and a dedicated project manager.`,
      category: 'Workflow & Outsourcing',
      tags: ['Outsourcing', 'Studio Operations', 'Scaling'],
      coverImage: '/images/showcase/clipping-after.jpg',
      authorName: 'Digi5 Editorial Team',
      readingTimeMinutes: 5,
      status: 'published',
      publishedAt: new Date('2026-08-22'),
    },
  ];

  for (const post of blogData) {
    await BlogPost.findOneAndUpdate({ slug: post.slug }, { $set: post }, { upsert: true, new: true });
  }
  console.log('Seeded BlogPosts (6 articles)');

  // 10. Seed Initial Demo Customer, User, Order, OrderItems, TrialRequest & Enquiry (only if empty)
  if ((await Customer.countDocuments()) === 0) {
    const demoUser = await User.create({
      name: 'Elena Rostova',
      email: 'elena@nordicapparel.co',
      company: 'Nordic Apparel Co.',
      phone: '+44 20 7946 0192',
      country: 'United Kingdom',
    });

    const demoCustomer = await Customer.create({
      userId: demoUser._id,
      name: 'Elena Rostova',
      email: 'elena@nordicapparel.co',
      company: 'Nordic Apparel Co.',
      phone: '+44 20 7946 0192',
      country: 'United Kingdom',
      monthlyVolume: '1,000-10,000',
      totalOrders: 1,
      totalTrials: 1,
      totalEnquiries: 1,
      estimatedLifetimeValue: '160.00',
      tags: ['apparel', 'vip'],
    });

    const sampleOrder = await Order.create({
      orderNumber: 'D5-2026-1001',
      customerId: demoCustomer._id,
      customerSnapshot: {
        name: demoCustomer.name,
        email: demoCustomer.email,
        company: demoCustomer.company,
        phone: demoCustomer.phone,
        specialInstructions: 'Match Shopify 2048px square preset with crisp pure white #FFFFFF background.',
      },
      specifications: {
        freeExtras: ['Cropping & alignment', 'Image resizing to specs', 'Color space conversion (sRGB/CMYK)'],
        presetSize: 'Shopify - 2048 × 2048px',
        widthPx: '2048',
        heightPx: '2048',
        dpi: '72 DPI (web / screen)',
        outputFormat: 'JPG (high quality)',
        maxFileSize: 'Under 2 MB',
        colorSpace: 'sRGB (standard web)',
        backgroundType: 'White (#FFFFFF)',
        backgroundHex: '#FFFFFF',
        additionalNotes: 'Leave 8% padding around each garment.',
      },
      imageLinks: ['https://drive.google.com/drive/folders/sample-autumn-drop'],
      totalImages: 110,
      subtotal: '160.00',
      estimatedTotal: '160.00',
      status: 'in_production',
    });

    await OrderItem.insertMany([
      {
        orderId: sampleOrder._id,
        pricingId: pricingMap['hollowman-ghost-mannequin']._id,
        categoryName: 'Product Photo Editing and enhancement',
        serviceName: 'Hollowman / ghost mannequin',
        unitPrice: '2.00',
        quantity: 60,
        lineTotal: '120.00',
      },
      {
        orderId: sampleOrder._id,
        pricingId: pricingMap['apparel-alignment']._id,
        categoryName: 'Product Photo Editing and enhancement',
        serviceName: 'Apparel alignment',
        unitPrice: '1.00',
        quantity: 40,
        lineTotal: '40.00',
      },
    ]);

    await TrialRequest.create({
      trialNumber: 'TRL-2026-1001',
      customerId: demoCustomer._id,
      customerName: 'Elena Rostova',
      email: 'elena@nordicapparel.co',
      company: 'Nordic Apparel Co.',
      monthlyVolume: '1,000-10,000',
      serviceInterest: 'Apparel & Ghost Mannequin',
      instructions: 'Please perform hollowman neck joint and steam out sleeve creases on these 3 blazer RAWs.',
      pastedLinks: ['https://www.dropbox.com/sh/sample-trial-blazers'],
      status: 'delivered',
      estimatedDeliveryAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    });

    await ContactEnquiry.create({
      customerId: demoCustomer._id,
      type: 'demo_booking',
      name: 'David Chen',
      email: 'david@metroautogroup.com',
      company: 'Metro Auto Group',
      phone: '+1 312 555 0148',
      service: 'Automotive Photo Editing Services',
      preferredDate: '2026-12-28',
      preferredTime: '11:00 AM',
      timezone: 'America/Chicago',
      message: 'Looking for Complete Cut showroom replacement for ~600 vehicles/month across 4 lots.',
      sourcePage: '/automotive-photo-editing-services',
      status: 'new',
    });
  }

  console.log('Database seeding completed successfully!');
  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
