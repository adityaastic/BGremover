import fs from 'fs';
import path from 'path';
import sharp from 'sharp';
import { removeBackgroundLocal, getJobProgress, getAiModelStatus } from '../src/lib/bg-remover.js';

const SCENARIOS = [
  {
    id: '01_white_car_on_white',
    label: '1. White car on white background',
    file: 'benchmarks/dataset/gt_images/gt_01_white_car_on_white.png',
  },
  {
    id: '02_white_bike_on_grey',
    label: '2. White/light bike on grey background',
    file: 'benchmarks/dataset/gt_images/gt_04_bike_on_light_grey.png',
  },
  {
    id: '03_black_car_on_black',
    label: '3. Black car on black background',
    file: 'benchmarks/dataset/gt_images/gt_05_black_car_on_black.png',
  },
  {
    id: '04_silver_vehicle_on_grey',
    label: '4. Silver vehicle on grey background',
    file: 'benchmarks/dataset/gt_images/gt_07_silver_coupe_on_grey.png',
  },
  {
    id: '05_busy_outdoor_car',
    label: '5. Car in busy outdoor environment',
    file: 'benchmarks/dataset/real/real_16_busy_outdoor_car.jpg',
  },
  {
    id: '06_motorcycle_thin_mirrors_spokes',
    label: '6. Motorcycle with thin mirrors & spokes',
    file: 'benchmarks/dataset/real/real_07_street_bike_wall.jpg',
  },
  {
    id: '07_transparent_glass_object',
    label: '7. Transparent glass object',
    file: 'benchmarks/dataset/real/real_11_transparent_wine_glass.jpg',
  },
  {
    id: '08_low_light_vehicle',
    label: '8. Low-light vehicle photograph',
    file: 'benchmarks/dataset/real/real_17_low_light_night_car.jpg',
  },
];

async function makeCheckerboard(w, h) {
  const buf = Buffer.allocUnsafe(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dark = ((x >> 4) + (y >> 4)) % 2 === 1;
      const v = dark ? 210 : 244;
      const idx = (y * w + x) * 4;
      buf[idx] = v;
      buf[idx + 1] = v;
      buf[idx + 2] = v;
      buf[idx + 3] = 255;
    }
  }
  return sharp(buf, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();
}

async function main() {
  const outDir = path.resolve(process.cwd(), 'benchmarks/results');
  fs.mkdirSync(outDir, { recursive: true });

  const cellW = 360;
  const cellH = 240;
  const checkerPng = await makeCheckerboard(cellW, cellH);
  const darkBgPng = await sharp({
    create: { width: cellW, height: cellH, channels: 4, background: { r: 16, g: 20, b: 26, alpha: 1 } },
  })
    .png()
    .toBuffer();

  const composites = [];
  const rows = [];

  for (let i = 0; i < SCENARIOS.length; i++) {
    const sc = SCENARIOS[i];
    const absFile = path.resolve(process.cwd(), sc.file);
    if (!fs.existsSync(absFile)) {
      throw new Error(`Missing test image: ${absFile}. Run "npm run dataset:ai" first.`);
    }

    const inputBuf = fs.readFileSync(absFile);
    const inMeta = await sharp(inputBuf).rotate().metadata();
    const jobId = `three_layer_${sc.id}`;

    const res = await removeBackgroundLocal(inputBuf, {
      jobId,
      returnDebugMasks: true,
    });
    const finalProg = getJobProgress(jobId);

    const outMeta = await sharp(res.pngBuffer).metadata();
    const dimsPreserved = outMeta.width === inMeta.width && outMeta.height === inMeta.height;
    if (!dimsPreserved || outMeta.format !== 'png' || !outMeta.hasAlpha) {
      throw new Error(
        `Validation failed for ${sc.id}: expected ${inMeta.width}x${inMeta.height} RGBA PNG, got ${outMeta.width}x${outMeta.height} ${outMeta.format} alpha=${outMeta.hasAlpha}`
      );
    }

    const rowData = {
      id: sc.id,
      label: sc.label,
      dimensions: `${res.width}x${res.height}`,
      dimsPreserved,
      processingMs: res.processingMs,
      layer1Ms: res.layer1?.durationMs || 0,
      layer2Ms: res.layer2?.durationMs || 0,
      contrastFusion: Boolean(res.usedContrastFusion),
      highResRefine: Boolean(res.usedHighResRefine),
      layer2Mode: res.layer2?.mode || 'unknown',
      alphaMattingApplied: Boolean(res.layer2?.alphaMattingApplied),
      routingReason: res.layer2?.routingReason || '',
      unknownBandRatio: res.layer2?.unknownBandRatio || 0,
      foregroundRatio: res.maskQuality?.foregroundRatio,
      edgeSoftRatio: res.maskQuality?.edgeSoftRatio,
      interiorTranslucencyRatio: res.maskQuality?.interiorTranslucencyRatio,
      perimeterComplexity: res.maskQuality?.perimeterComplexity,
      confidenceScore: res.maskQuality?.confidenceScore,
      lowConfidence: Boolean(res.lowConfidence),
      progressCompleted: finalProg?.percent === 100,
    };
    rows.push(rowData);

    console.log(
      `[${sc.id}] ${rowData.dimensions} | ${rowData.processingMs}ms | L2=${rowData.layer2Mode} (matting=${rowData.alphaMattingApplied}) | fg=${rowData.foregroundRatio}% soft=${rowData.edgeSoftRatio}% conf=${rowData.confidenceScore}`
    );

    const fitOpts = { fit: 'contain', background: { r: 245, g: 246, b: 248, alpha: 1 } };
    const col1 = await sharp(inputBuf).rotate().resize(cellW, cellH, fitOpts).png().toBuffer();
    const col2 = await sharp(res.rawMaskPngBuffer)
      .resize(cellW, cellH, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 1 } })
      .png()
      .toBuffer();
    const col3 = await sharp(res.refinedMaskPngBuffer)
      .resize(cellW, cellH, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 1 } })
      .png()
      .toBuffer();
    const cutSmall = await sharp(res.pngBuffer)
      .resize(cellW, cellH, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png()
      .toBuffer();
    const col4 = await sharp(checkerPng).composite([{ input: cutSmall }]).png().toBuffer();
    const col5 = await sharp(darkBgPng).composite([{ input: cutSmall }]).png().toBuffer();

    const top = i * cellH;
    composites.push(
      { input: col1, left: 0, top },
      { input: col2, left: cellW, top },
      { input: col3, left: cellW * 2, top },
      { input: col4, left: cellW * 3, top },
      { input: col5, left: cellW * 4, top }
    );
  }

  const sheetPath = path.join(outDir, 'three_layer_comparison.jpg');
  await sharp({
    create: {
      width: cellW * 5,
      height: cellH * SCENARIOS.length,
      channels: 3,
      background: { r: 255, g: 255, b: 255 },
    },
  })
    .composite(composites)
    .jpeg({ quality: 88 })
    .toFile(sheetPath);

  const report = {
    timestamp: new Date().toISOString(),
    status: getAiModelStatus(),
    columns: [
      'Original',
      'Layer 1 Raw AI Mask',
      'Layer 2 Refined/Matted Mask',
      'Final Transparent PNG (Checkerboard)',
      'Final PNG on Dark Backdrop (Anti-Halo)',
    ],
    results: rows,
  };
  const reportPath = path.join(outDir, 'three_layer_report.json');
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
  console.log(`\nSaved visual sheet: ${sheetPath}`);
  console.log(`Saved JSON report: ${reportPath}`);
  process.exit(0);
}

main().catch((err) => {
  console.error('Three-layer verification failed:', err);
  process.exit(1);
});
