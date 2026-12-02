export const PRIMARY_SAMPLE_URL = "/sample-images/ppt-primary-butterfly.jpg";
export const PRIMARY_SAMPLE_FILENAME = "ppt-primary-butterfly.jpg";
export const PRIMARY_SAMPLE_LABEL = "Primary Capstone Sample (Original PPT Red Admiral)";
export const PRIMARY_SAMPLE_META = {
  filename: PRIMARY_SAMPLE_FILENAME,
  format: "JPEG",
  width: 370,
  height: 264,
  fileSizeBytes: 26718,
  description:
    "Exact Red Admiral butterfly reference image extracted from CAPSTONE PPT APPLIED MATHS.pptx (Slide 5).",
};

export async function fetchPrimarySampleFile(): Promise<File> {
  const response = await fetch(PRIMARY_SAMPLE_URL);
  if (!response.ok) {
    throw new Error("Could not load Primary Capstone Sample image from public assets.");
  }
  const blob = await response.blob();
  return new File([blob], PRIMARY_SAMPLE_FILENAME, {
    type: blob.type || "image/jpeg",
  });
}

