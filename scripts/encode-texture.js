import sharp from 'sharp';

// Keep original dimensions and exact alpha for atlas UVs and cutout edges.
// Height and mask values are shader inputs, so preserve their RGB as well.
async function encodeTexture(key,png) {
  const lossless=/_height_|_mask_/.test(key);
  const webp=await sharp(png).webp({quality:86,alphaQuality:100,lossless,effort:3,smartSubsample:true}).toBuffer();
  return webp.length<png.length?webp:png;
}
export {encodeTexture};
