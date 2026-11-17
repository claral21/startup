const { S3Client, PutObjectCommand, GetObjectCommand } = require('@aws-sdk/client-s3');

// With no credentials given, the SDK looks in the standard places: the ~/.aws/credentials
// file on your computer, and the instance role when running on EC2.
const s3 = new S3Client({ region: 'us-east-1' });

const bucketName = 'metronome-sounds-919800783868-us-east-1-an';

async function uploadFile(fileName, fileContent, contentType) {
  const command = new PutObjectCommand({
    Bucket: bucketName,
    Key: fileName,
    Body: fileContent,
    ContentType: contentType, // e.g. 'audio/mp4'; lets browsers play the file correctly
  });
  return s3.send(command);
}

// Note: transformToString only makes sense for text files. Audio would need
// transformToByteArray, or a presigned link instead.
async function readFile(fileName) {
  const command = new GetObjectCommand({
    Bucket: bucketName,
    Key: fileName,
  });
  const { Body } = await s3.send(command);
  return Body.transformToString();
}

// Reads a file back as raw bytes (works for audio), along with its content type.
async function getFile(fileName) {
  const command = new GetObjectCommand({
    Bucket: bucketName,
    Key: fileName,
  });
  const { Body, ContentType } = await s3.send(command);
  return { bytes: await Body.transformToByteArray(), contentType: ContentType };
}

module.exports = {
  uploadFile,
  readFile,
  getFile,
};