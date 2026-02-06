import multer from "multer";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import sharp from "sharp";
import PDFDocument from "pdfkit";
import { v4 as uuidv4 } from "uuid";
import cloudinary from "cloudinary";
import AWS from "aws-sdk";

// Storage configurations
const storageConfig = {
  local: {
    uploadDir: path.join(process.cwd(), "uploads"),
    maxFileSize: 10 * 1024 * 1024, // 10MB
    allowedTypes: ['image/jpeg', 'image/png', 'image/gif', 'application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
    enabled: process.env.STORAGE_TYPE === 'local' || !process.env.STORAGE_TYPE
  },

  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME,
    apiKey: process.env.CLOUDINARY_API_KEY,
    apiSecret: process.env.CLOUDINARY_API_SECRET,
    enabled: process.env.STORAGE_TYPE === 'cloudinary'
  },

  s3: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
    region: process.env.AWS_REGION || 'us-east-1',
    bucketName: process.env.AWS_S3_BUCKET,
    enabled: process.env.STORAGE_TYPE === 's3'
  }
};

// File type configurations
const fileTypes = {
  image: {
    extensions: ['.jpg', '.jpeg', '.png', '.gif', '.webp'],
    mimeTypes: ['image/jpeg', 'image/png', 'image/gif', 'image/webp'],
    maxSize: 5 * 1024 * 1024 // 5MB
  },

  document: {
    extensions: ['.pdf', '.doc', '.docx', '.txt', '.rtf'],
    mimeTypes: ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'text/plain', 'application/rtf'],
    maxSize: 10 * 1024 * 1024 // 10MB
  },

  spreadsheet: {
    extensions: ['.xls', '.xlsx', '.csv'],
    mimeTypes: ['application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'text/csv'],
    maxSize: 5 * 1024 * 1024 // 5MB
  },

  video: {
    extensions: ['.mp4', '.avi', '.mov', '.wmv'],
    mimeTypes: ['video/mp4', 'video/avi', 'video/quicktime', 'video/x-ms-wmv'],
    maxSize: 100 * 1024 * 1024 // 100MB
  }
};

// Document categories and their requirements
const documentCategories = {
  id_document: {
    name: "ID Document",
    required: true,
    maxFiles: 2,
    description: "National ID, Passport, or Driver's License",
    acceptedTypes: ['image', 'document']
  },

  proof_of_address: {
    name: "Proof of Address",
    required: false,
    maxFiles: 3,
    description: "Utility bill, Bank statement, or Rental agreement",
    acceptedTypes: ['image', 'document']
  },

  income_proof: {
    name: "Income Proof",
    required: false,
    maxFiles: 5,
    description: "Pay slips, Tax returns, Bank statements",
    acceptedTypes: ['image', 'document', 'spreadsheet']
  },

  policy_document: {
    name: "Policy Document",
    required: true,
    maxFiles: 10,
    description: "Policy schedules, Certificates, Endorsements",
    acceptedTypes: ['document', 'image']
  },

  claim_document: {
    name: "Claim Document",
    required: true,
    maxFiles: 20,
    description: "Police reports, Medical reports, Repair estimates",
    acceptedTypes: ['image', 'document']
  },

  medical_report: {
    name: "Medical Report",
    required: false,
    maxFiles: 10,
    description: "Medical certificates, Hospital reports, Doctor's notes",
    acceptedTypes: ['image', 'document']
  },

  financial_statement: {
    name: "Financial Statement",
    required: false,
    maxFiles: 5,
    description: "Balance sheets, Profit & Loss statements",
    acceptedTypes: ['document', 'spreadsheet']
  }
};

class DocumentService {
  constructor() {
    this.initializeStorage();
    this.initializeDirectories();
  }

  /**
   * Initialize storage providers
   */
  initializeStorage() {
    // Cloudinary
    if (storageConfig.cloudinary.enabled) {
      cloudinary.v2.config({
        cloud_name: storageConfig.cloudinary.cloudName,
        api_key: storageConfig.cloudinary.apiKey,
        api_secret: storageConfig.cloudinary.apiSecret
      });
      console.log('✅ Cloudinary storage initialized');
    }

    // AWS S3
    if (storageConfig.s3.enabled) {
      AWS.config.update({
        accessKeyId: storageConfig.s3.accessKeyId,
        secretAccessKey: storageConfig.s3.secretAccessKey,
        region: storageConfig.s3.region
      });
      this.s3 = new AWS.S3();
      console.log('✅ AWS S3 storage initialized');
    }
  }

  /**
   * Initialize local directories
   */
  initializeDirectories() {
    const directories = [
      'uploads/temp',
      'uploads/documents',
      'uploads/images',
      'uploads/policies',
      'uploads/claims',
      'uploads/users',
      'uploads/processed'
    ];

    directories.forEach(dir => {
      const fullPath = path.join(process.cwd(), dir);
      if (!fs.existsSync(fullPath)) {
        fs.mkdirSync(fullPath, { recursive: true });
      }
    });
  }

  /**
   * Get multer storage configuration
   */
  getMulterStorage() {
    return multer.diskStorage({
      destination: (req, file, cb) => {
        const uploadPath = this.getUploadPath(req, file);
        cb(null, uploadPath);
      },
      filename: (req, file, cb) => {
        const filename = this.generateFilename(file);
        cb(null, filename);
      }
    });
  }

  /**
   * Get multer upload middleware
   */
  getUploadMiddleware(options = {}) {
    const storage = this.getMulterStorage();

    const uploadOptions = {
      storage,
      limits: {
        fileSize: options.maxFileSize || storageConfig.local.maxFileSize,
        files: options.maxFiles || 10
      },
      fileFilter: (req, file, cb) => {
        this.validateFile(file, cb, options);
      }
    };

    if (options.multiple) {
      return multer(uploadOptions).array(options.fieldName || 'files', options.maxFiles || 10);
    } else {
      return multer(uploadOptions).single(options.fieldName || 'file');
    }
  }

  /**
   * Upload file to storage
   */
  async uploadFile(file, options = {}) {
    try {
      const fileInfo = await this.processFile(file, options);

      let uploadResult;

      switch (this.getStorageType()) {
        case 'cloudinary':
          uploadResult = await this.uploadToCloudinary(fileInfo, options);
          break;

        case 's3':
          uploadResult = await this.uploadToS3(fileInfo, options);
          break;

        default:
          uploadResult = await this.uploadToLocal(fileInfo, options);
      }

      // Generate thumbnails for images
      if (fileInfo.category === 'image') {
        await this.generateThumbnails(fileInfo, uploadResult);
      }

      // Extract text from documents if needed
      if (options.extractText && fileInfo.category === 'document') {
        fileInfo.extractedText = await this.extractText(fileInfo);
      }

      return {
        success: true,
        fileId: fileInfo.fileId,
        filename: fileInfo.filename,
        originalName: fileInfo.originalName,
        mimeType: fileInfo.mimeType,
        size: fileInfo.size,
        url: uploadResult.url,
        publicId: uploadResult.publicId,
        category: fileInfo.category,
        metadata: fileInfo.metadata,
        uploadedAt: new Date()
      };

    } catch (error) {
      console.error('File upload error:', error);
      throw new Error(`File upload failed: ${error.message}`);
    }
  }

  /**
   * Process file before upload
   */
  async processFile(file, options = {}) {
    const fileId = uuidv4();
    const fileExtension = path.extname(file.originalname).toLowerCase();
    const category = this.determineFileCategory(file, fileExtension);

    // Validate file
    this.validateFileContent(file, category);

    const processedFile = {
      ...file,
      fileId,
      category,
      extension: fileExtension,
      metadata: await this.extractMetadata(file, category)
    };

    // Optimize images
    if (category === 'image' && options.optimize !== false) {
      processedFile.buffer = await this.optimizeImage(file.buffer, options);
    }

    return processedFile;
  }

  /**
   * Upload to local storage
   */
  async uploadToLocal(fileInfo, options) {
    const uploadPath = this.getUploadPath({}, fileInfo);
    const fullPath = path.join(uploadPath, fileInfo.filename);

    // Ensure directory exists
    const dir = path.dirname(fullPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    // Write file
    await fs.promises.writeFile(fullPath, fileInfo.buffer || fileInfo.path);

    return {
      url: `/uploads/${path.relative(path.join(process.cwd(), 'uploads'), fullPath).replace(/\\/g, '/')}`,
      publicId: fileInfo.fileId,
      localPath: fullPath
    };
  }

  /**
   * Upload to Cloudinary
   */
  async uploadToCloudinary(fileInfo, options) {
    const uploadOptions = {
      public_id: fileInfo.fileId,
      resource_type: fileInfo.category === 'image' ? 'image' : 'raw',
      folder: options.folder || `tsehay-insurance/${fileInfo.category}`,
      ...options.cloudinaryOptions
    };

    const result = await cloudinary.v2.uploader.upload(fileInfo.path || fileInfo.buffer, uploadOptions);

    return {
      url: result.secure_url,
      publicId: result.public_id,
      cloudinaryData: result
    };
  }

  /**
   * Upload to AWS S3
   */
  async uploadToS3(fileInfo, options) {
    const key = `${options.folder || fileInfo.category}/${fileInfo.fileId}${fileInfo.extension}`;

    const uploadParams = {
      Bucket: storageConfig.s3.bucketName,
      Key: key,
      Body: fileInfo.buffer || fs.createReadStream(fileInfo.path),
      ContentType: fileInfo.mimetype,
      Metadata: {
        originalName: fileInfo.originalname,
        uploadedAt: new Date().toISOString()
      }
    };

    const result = await this.s3.upload(uploadParams).promise();

    return {
      url: result.Location,
      publicId: key,
      s3Data: result
    };
  }

  /**
   * Delete file from storage
   */
  async deleteFile(publicId, storageType = null) {
    try {
      const type = storageType || this.getStorageType();

      switch (type) {
        case 'cloudinary':
          await cloudinary.v2.uploader.destroy(publicId);
          break;

        case 's3':
          await this.s3.deleteObject({
            Bucket: storageConfig.s3.bucketName,
            Key: publicId
          }).promise();
          break;

        default:
          // For local storage, we need the file path
          if (publicId.startsWith('/uploads/')) {
            const filePath = path.join(process.cwd(), publicId);
            if (fs.existsSync(filePath)) {
              fs.unlinkSync(filePath);
            }
          }
      }

      return { success: true };

    } catch (error) {
      console.error('File deletion error:', error);
      throw new Error(`File deletion failed: ${error.message}`);
    }
  }

  /**
   * Get file URL
   */
  getFileUrl(publicId, storageType = null) {
    const type = storageType || this.getStorageType();

    switch (type) {
      case 'cloudinary':
        return `https://res.cloudinary.com/${storageConfig.cloudinary.cloudName}/image/upload/${publicId}`;

      case 's3':
        return `https://${storageConfig.s3.bucketName}.s3.${storageConfig.s3.region}.amazonaws.com/${publicId}`;

      default:
        return publicId.startsWith('/') ? publicId : `/uploads/${publicId}`;
    }
  }

  /**
   * Generate thumbnails for images
   */
  async generateThumbnails(fileInfo, uploadResult) {
    try {
      const sizes = [
        { name: 'thumb', width: 150, height: 150 },
        { name: 'medium', width: 500, height: 500 },
        { name: 'large', width: 1000, height: 1000 }
      ];

      const thumbnails = {};

      for (const size of sizes) {
        const thumbnailBuffer = await sharp(fileInfo.buffer)
          .resize(size.width, size.height, {
            fit: 'inside',
            withoutEnlargement: true
          })
          .jpeg({ quality: 80 })
          .toBuffer();

        const thumbnailFile = {
          ...fileInfo,
          buffer: thumbnailBuffer,
          filename: `${fileInfo.fileId}_${size.name}.jpg`,
          originalname: `${fileInfo.originalname}_${size.name}.jpg`
        };

        const thumbnailResult = await this.uploadFile(thumbnailFile, {
          folder: `${fileInfo.category}/thumbnails`
        });

        thumbnails[size.name] = thumbnailResult;
      }

      return thumbnails;

    } catch (error) {
      console.error('Thumbnail generation error:', error);
      return {};
    }
  }

  /**
   * Extract text from documents
   */
  async extractText(fileInfo) {
    try {
      // This would integrate with OCR services like Tesseract or Google Cloud Vision
      // For now, return placeholder
      return "Text extraction not implemented yet";
    } catch (error) {
      console.error('Text extraction error:', error);
      return "";
    }
  }

  /**
   * Extract file metadata
   */
  async extractMetadata(file, category) {
    const metadata = {
      size: file.size,
      uploadedAt: new Date(),
      checksum: await this.generateChecksum(file)
    };

    // Image specific metadata
    if (category === 'image') {
      try {
        const imageInfo = await sharp(file.buffer || file.path).metadata();
        metadata.dimensions = {
          width: imageInfo.width,
          height: imageInfo.height
        };
        metadata.format = imageInfo.format;
        metadata.colorSpace = imageInfo.space;
      } catch (error) {
        console.error('Image metadata extraction error:', error);
      }
    }

    // PDF specific metadata
    if (category === 'document' && file.mimetype === 'application/pdf') {
      // Extract PDF metadata
      metadata.pages = 1; // Placeholder
    }

    return metadata;
  }

  /**
   * Optimize images
   */
  async optimizeImage(buffer, options = {}) {
    try {
      const image = sharp(buffer);
      const metadata = await image.metadata();

      // Resize if too large
      const maxWidth = options.maxWidth || 2000;
      const maxHeight = options.maxHeight || 2000;

      if (metadata.width > maxWidth || metadata.height > maxHeight) {
        image.resize(maxWidth, maxHeight, {
          fit: 'inside',
          withoutEnlargement: true
        });
      }

      // Compress based on format
      const quality = options.quality || 80;
      const format = options.format || metadata.format || 'jpeg';

      switch (format) {
        case 'jpeg':
        case 'jpg':
          image.jpeg({ quality });
          break;
        case 'png':
          image.png({ quality, compressionLevel: 9 });
          break;
        case 'webp':
          image.webp({ quality });
          break;
        default:
          image.jpeg({ quality });
      }

      return await image.toBuffer();

    } catch (error) {
      console.error('Image optimization error:', error);
      return buffer;
    }
  }

  /**
   * Validate file
   */
  validateFile(file, cb, options = {}) {
    const fileExtension = path.extname(file.originalname).toLowerCase();
    const category = this.determineFileCategory(file, fileExtension);

    // Check file type
    if (!category) {
      return cb(new Error('Invalid file type'), false);
    }

    // Check file size
    const maxSize = options.maxFileSize || fileTypes[category].maxSize;
    if (file.size > maxSize) {
      return cb(new Error(`File size exceeds ${maxSize / (1024 * 1024)}MB limit`), false);
    }

    // Check specific category requirements
    if (options.category) {
      const categoryConfig = documentCategories[options.category];
      if (categoryConfig && !categoryConfig.acceptedTypes.includes(category)) {
        return cb(new Error(`File type not allowed for ${categoryConfig.name}`), false);
      }
    }

    cb(null, true);
  }

  /**
   * Validate file content
   */
  validateFileContent(file, category) {
    // Additional content validation could be implemented here
    // For example, checking for malicious content, viruses, etc.
    return true;
  }

  /**
   * Determine file category
   */
  determineFileCategory(file, extension) {
    for (const [category, config] of Object.entries(fileTypes)) {
      if (config.extensions.includes(extension) || config.mimeTypes.includes(file.mimetype)) {
        return category;
      }
    }
    return null;
  }

  /**
   * Generate secure filename
   */
  generateFilename(file) {
    const timestamp = Date.now();
    const random = crypto.randomBytes(8).toString('hex');
    const extension = path.extname(file.originalname);
    return `${timestamp}_${random}${extension}`;
  }

  /**
   * Get upload path
   */
  getUploadPath(req, file) {
    const category = this.determineFileCategory(file, path.extname(file.originalname));
    const userId = req.user?.id || 'anonymous';
    return path.join(storageConfig.local.uploadDir, category || 'documents', userId);
  }

  /**
   * Generate file checksum
   */
  async generateChecksum(file) {
    const hash = crypto.createHash('sha256');
    const data = file.buffer || fs.readFileSync(file.path);
    hash.update(data);
    return hash.digest('hex');
  }

  /**
   * Get storage type
   */
  getStorageType() {
    if (storageConfig.cloudinary.enabled) return 'cloudinary';
    if (storageConfig.s3.enabled) return 's3';
    return 'local';
  }

  /**
   * Generate PDF document
   */
  async generatePDF(data, template = 'default') {
    try {
      const doc = new PDFDocument();
      const buffers = [];

      doc.on('data', buffers.push.bind(buffers));
      doc.on('end', () => {});

      // Add content based on template
      switch (template) {
        case 'policy_schedule':
          this.generatePolicySchedulePDF(doc, data);
          break;

        case 'claim_acknowledgment':
          this.generateClaimAcknowledgmentPDF(doc, data);
          break;

        default:
          this.generateDefaultPDF(doc, data);
      }

      doc.end();

      return new Promise((resolve) => {
        doc.on('end', () => {
          const pdfBuffer = Buffer.concat(buffers);
          resolve(pdfBuffer);
        });
      });

    } catch (error) {
      console.error('PDF generation error:', error);
      throw new Error(`PDF generation failed: ${error.message}`);
    }
  }

  /**
   * Generate policy schedule PDF
   */
  generatePolicySchedulePDF(doc, data) {
    doc.fontSize(20).text('Insurance Policy Schedule', { align: 'center' });
    doc.moveDown();

    doc.fontSize(12);
    doc.text(`Policy Number: ${data.policyNumber}`);
    doc.text(`Customer: ${data.customerName}`);
    doc.text(`Effective Date: ${data.effectiveDate}`);
    doc.text(`Expiry Date: ${data.expiryDate}`);
    doc.text(`Sum Insured: ${data.sumInsured} ${data.currency}`);

    if (data.coverages && data.coverages.length > 0) {
      doc.moveDown();
      doc.fontSize(14).text('Coverages:');
      data.coverages.forEach(coverage => {
        doc.fontSize(10).text(`- ${coverage.name}: ${coverage.limitAmount} ${data.currency}`);
      });
    }
  }

  /**
   * Generate claim acknowledgment PDF
   */
  generateClaimAcknowledgmentPDF(doc, data) {
    doc.fontSize(20).text('Claim Acknowledgment', { align: 'center' });
    doc.moveDown();

    doc.fontSize(12);
    doc.text(`Claim Number: ${data.claimNumber}`);
    doc.text(`Policy Number: ${data.policyNumber}`);
    doc.text(`Customer: ${data.customerName}`);
    doc.text(`Incident Date: ${data.incidentDate}`);
    doc.text(`Submitted Date: ${data.submittedDate}`);
    doc.text(`Status: ${data.status}`);

    doc.moveDown();
    doc.text('Thank you for submitting your claim. We will process it within 5-7 business days.');
  }

  /**
   * Generate default PDF
   */
  generateDefaultPDF(doc, data) {
    doc.fontSize(16).text(data.title || 'Document', { align: 'center' });
    doc.moveDown();

    if (data.content) {
      doc.fontSize(12).text(data.content);
    }
  }

  /**
   * Get document statistics
   */
  async getDocumentStats(filters = {}) {
    // This would aggregate document statistics from the database
    // Implementation depends on document model structure
    return {
      totalDocuments: 0,
      totalSize: 0,
      documentsByType: {},
      documentsByCategory: {},
      recentUploads: []
    };
  }

  /**
   * Clean up temporary files
   */
  async cleanupTempFiles(maxAge = 24 * 60 * 60 * 1000) { // 24 hours
    try {
      const tempDir = path.join(process.cwd(), 'uploads/temp');
      const files = await fs.promises.readdir(tempDir);

      for (const file of files) {
        const filePath = path.join(tempDir, file);
        const stats = await fs.promises.stat(filePath);

        if (Date.now() - stats.mtime.getTime() > maxAge) {
          await fs.promises.unlink(filePath);
        }
      }

      console.log('Temporary files cleanup completed');

    } catch (error) {
      console.error('Temp files cleanup error:', error);
    }
  }
}

// Export singleton instance
const documentService = new DocumentService();

export default documentService;

// Export class for testing
export { DocumentService };

// Export utilities
export { documentCategories, fileTypes, storageConfig };