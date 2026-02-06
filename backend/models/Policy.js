import mongoose from "mongoose";
import moment from "moment";
import mongoosePaginate from "mongoose-paginate-v2";

// Comprehensive Policy Schema for Insurance Portal
const modificationSchema = new mongoose.Schema({
  modificationId: { type: String, unique: true, sparse: true },
  date: { type: Date, default: Date.now, index: true },
  type: {
    type: String,
    enum: ["endorsement", "renewal", "cancellation", "reinstatement", "suspension", "resumption", "extension", "reduction"],
    required: true
  },
  description: { type: String, required: true },
  reason: String,
  premiumAdjustment: { type: Number, default: 0 },
  sumInsuredAdjustment: { type: Number, default: 0 },
  feeAdjustment: { type: Number, default: 0 },
  oldValues: mongoose.Schema.Types.Mixed,
  newValues: mongoose.Schema.Types.Mixed,
  issuedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: function () { return !!this.modificationId; } },
  approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  effectiveDate: { type: Date, required: true },
  documents: [{
    name: String,
    url: String,
    uploadedAt: { type: Date, default: Date.now }
  }],
  status: {
    type: String,
    enum: ["pending", "approved", "rejected", "cancelled"],
    default: "approved"
  },
  notes: String
}, { timestamps: true });

const coverageSchema = new mongoose.Schema({
  coverageId: { type: String, required: true, unique: true, sparse: true },
  code: { type: String, required: true, index: true }, // e.g., "OWN_DAMAGE", "TP_LIABILITY"
  name: { type: String, required: true },
  description: String,
  category: {
    type: String,
    enum: ["property_damage", "liability", "personal_accident", "medical", "theft", "fire", "natural_disaster", "terrorism", "cyber", "business_interruption"],
    required: true
  },
  limitAmount: { type: Number, required: true, min: 0 },
  limitType: {
    type: String,
    enum: ["per_accident", "per_person", "per_item", "aggregate", "unlimited"],
    default: "per_accident"
  },
  deductibleAmount: { type: Number, default: 0, min: 0 },
  deductibleType: {
    type: String,
    enum: ["fixed", "percentage_of_loss", "percentage_of_sum", "first_loss"],
    default: "fixed"
  },
  premiumContribution: { type: Number, default: 0, min: 0 },
  isOptional: { type: Boolean, default: false },
  isSelected: { type: Boolean, default: true },
  exclusions: [String],
  conditions: [String],
  subLimits: [{
    name: String,
    amount: Number,
    type: String
  }],
  metadata: {
    riskFactor: { type: Number, min: 0, max: 1, default: 0.5 },
    claimFrequency: { type: Number, min: 0, max: 1, default: 0.1 },
    severityIndex: { type: Number, min: 0, max: 10, default: 5 }
  }
});

const exclusionSchema = new mongoose.Schema({
  code: { type: String, required: true },
  name: { type: String, required: true },
  description: String,
  category: {
    type: String,
    enum: ["standard", "specific", "territorial", "conditional"],
    default: "standard"
  },
  isApplicable: { type: Boolean, default: true }
});

const conditionSchema = new mongoose.Schema({
  code: { type: String, required: true },
  name: { type: String, required: true },
  description: String,
  category: {
    type: String,
    enum: ["duty_of_disclosure", "claims_procedure", "general_condition", "specific_condition"],
    default: "general_condition"
  },
  isMandatory: { type: Boolean, default: true }
});

const policySchema = new mongoose.Schema({
  // Policy Identification
  policyNumber: {
    type: String,
    required: true,
    unique: true,
    match: /^[A-Z0-9]{2,10}(-[A-Z0-9]{2,10}){1,4}$/
  },
  previousPolicyNumber: { type: String }, // Link to renewal chain
  renewalNumber: { type: Number, default: 1 }, // 1 for new, 2 for first renewal, etc.
  masterPolicyNumber: String, // For group policies
  certificateNumber: String, // For individual certificates under group policy
  quoteReference: String, // Link to original quote

  // Core Classification
  lineOfBusiness: {
    type: String,
    enum: ["motor", "property", "medical", "life", "travel", "liability", "marine", "aviation", "engineering", "bonds", "pecuniary", "cyber"],
    required: true
  },
  subLineOfBusiness: String, // e.g., "private_car", "commercial_vehicle", "fire", "burglary"
  productCode: { type: String, required: true },
  productName: { type: String, required: true },
  productVersion: { type: String, default: "1.0" },
  policyType: {
    type: String,
    enum: ["individual", "group", "master", "certificate", "blanket"],
    default: "individual"
  },

  // Parties Involved
  customerId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  agentId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  subAgentId: { type: mongoose.Schema.Types.ObjectId, ref: "User" }, // For hierarchical agent structures
  underwriterId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  claimsHandlerId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  supervisorId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  branchId: String, // Branch office identifier

  // Policy Status and Workflow
  status: {
    type: String,
    enum: ["draft", "quoted", "referred", "under_review", "approved", "active", "expired", "cancelled", "lapsed", "suspended", "pending_payment", "payment_failed", "rejected"],
    default: "draft"
  },
  subStatus: String, // More granular status
  statusReason: String,
  statusChangedAt: { type: Date, default: Date.now },
  statusChangedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },

  // Dates (Comprehensive)
  quoteDate: Date,
  applicationDate: Date,
  inceptionDate: { type: Date, required: true },
  effectiveDate: { type: Date, required: true },
  expiryDate: { type: Date, required: true },
  issueDate: Date,
  cancellationDate: Date,
  reinstatementDate: Date,
  lastRenewalDate: Date,
  nextRenewalDate: Date,

  // Financial Information (Comprehensive)
  currency: { type: String, default: "ETB", enum: ["ETB", "USD", "EUR", "GBP"] },
  exchangeRate: { type: Number, default: 1 }, // Rate to base currency
  sumInsured: { type: Number, required: true, min: 0 },
  sumInsuredType: {
    type: String,
    enum: ["fixed", "agreed_value", "market_value", "indemnity"],
    default: "fixed"
  },
  maximumSumInsured: Number, // For policies with variable limits
  minimumSumInsured: Number,

  premiumBreakdown: {
    netPremium: { type: Number, required: true, min: 0 }, // Risk Premium
    basicPremium: { type: Number, default: 0 },
    loadings: {
      amount: { type: Number, default: 0 },
      breakdown: {
        riskLoading: { type: Number, default: 0 },
        expenseLoading: { type: Number, default: 0 },
        profitLoading: { type: Number, default: 0 }
      }
    },
    discounts: {
      amount: { type: Number, default: 0 },
      breakdown: {
        noClaimBonus: { type: Number, default: 0 },
        loyaltyDiscount: { type: Number, default: 0 },
        volumeDiscount: { type: Number, default: 0 },
        agentDiscount: { type: Number, default: 0 }
      }
    },
    grossPremium: { type: Number, required: true, min: 0 },
    commissions: {
      amount: { type: Number, default: 0 },
      agentCommission: { type: Number, default: 0 },
      subAgentCommission: { type: Number, default: 0 },
      overrideCommission: { type: Number, default: 0 }
    },
    taxes: {
      vat: { type: Number, default: 0 },
      stampDuty: { type: Number, default: 0 },
      otherTaxes: { type: Number, default: 0 }
    },
    fees: {
      adminFee: { type: Number, default: 0 },
      inspectionFee: { type: Number, default: 0 },
      certificateFee: { type: Number, default: 0 },
      otherFees: { type: Number, default: 0 }
    },
    totalPayable: { type: Number, required: true, min: 0 },
    totalPaid: { type: Number, default: 0 },
    outstandingBalance: { type: Number, default: 0 }
  },

  // Payment Information
  paymentPlan: {
    frequency: {
      type: String,
      enum: ["single", "monthly", "quarterly", "semi_annual", "annual"],
      default: "single"
    },
    numberOfInstallments: { type: Number, default: 1 },
    installmentAmount: { type: Number, default: 0 },
    firstInstallmentDate: Date,
    lastInstallmentDate: Date,
    installments: [{
      installmentNumber: { type: Number, required: true },
      dueDate: { type: Date, required: true },
      amount: { type: Number, required: true },
      status: {
        type: String,
        enum: ["pending", "paid", "overdue", "cancelled", "waived"],
        default: "pending"
      },
      paymentDate: Date,
      paymentRef: { type: mongoose.Schema.Types.ObjectId, ref: "Payment" },
      paymentMethod: String,
      latePaymentFee: { type: Number, default: 0 },
      reminderSent: { type: Boolean, default: false },
      reminderDate: Date
    }],
    gracePeriod: { type: Number, default: 30 }, // Days
    latePaymentPolicy: {
      feeType: { type: String, enum: ["fixed", "percentage"], default: "percentage" },
      feeAmount: { type: Number, default: 0.02 }, // 2% or fixed amount
      maxLateFee: Number
    }
  },
  paymentReceipt: {
    url: String,
    uploadedAt: Date,
    verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    verifiedAt: Date,
    notes: String
  },

  // Risk Assessment and Rating
  riskAssessment: {
    riskScore: { type: Number, min: 0, max: 100 },
    riskGrade: {
      type: String,
      enum: ["very_low", "low", "medium", "high", "very_high"],
      default: "medium"
    },
    riskFactors: [{
      factor: String,
      impact: { type: String, enum: ["low", "medium", "high"] },
      weight: { type: Number, min: 0, max: 1 },
      score: Number
    }],
    underwritingDecision: {
      type: String,
      enum: ["accepted", "declined", "referred", "conditional_acceptance"],
      default: "accepted"
    },
    underwritingNotes: String,
    underwrittenBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    underwrittenAt: Date
  },

  // Coverage Details (Comprehensive)
  coverages: [coverageSchema],
  exclusions: [exclusionSchema],
  conditions: [conditionSchema],

  // Risk Details - Motor (Enhanced)
  riskDetailsMotor: {
    vehicleType: {
      type: String,
      enum: ["private_car", "commercial_vehicle", "motorcycle", "three_wheeler", "tractor", "construction_equipment"]
    },
    make: { type: String, required: function () { return this.lineOfBusiness === 'motor'; } },
    model: { type: String, required: function () { return this.lineOfBusiness === 'motor'; } },
    variant: String,
    yearOfManufacture: { type: Number, required: function () { return this.lineOfBusiness === 'motor'; }, min: 1900, max: new Date().getFullYear() + 1 },
    bodyType: {
      type: String,
      enum: ["sedan", "suv", "hatchback", "coupe", "convertible", "wagon", "pickup", "van", "truck", "bus", "motorcycle"]
    },
    usage: {
      type: String,
      enum: ["private", "commercial", "taxi", "rental", "ambulance", "fire_fighting", "police", "goods_carrying"],
      required: function () { return this.lineOfBusiness === 'motor'; }
    },
    chassisNumber: { type: String, required: function () { return this.lineOfBusiness === 'motor'; }, unique: true, sparse: true },
    engineNumber: { type: String, required: function () { return this.lineOfBusiness === 'motor'; } },
    plateNumber: { type: String, required: function () { return this.lineOfBusiness === 'motor'; }, unique: true, sparse: true },
    registrationNumber: String,
    seatingCapacity: { type: Number, required: function () { return this.lineOfBusiness === 'motor'; }, min: 1 },
    fuelType: {
      type: String,
      enum: ["petrol", "diesel", "electric", "hybrid", "cng", "lpg"]
    },
    engineCapacityCC: { type: Number, min: 50 },
    cubicCapacity: Number,
    color: String,
    currentMileage: { type: Number, min: 0 },
    marketValue: { type: Number, min: 0 },
    agreedValue: Number,
    purchasePrice: Number,
    purchaseDate: Date,
    accessoriesValue: { type: Number, default: 0 },
    isFinanced: { type: Boolean, default: false },
    financierName: String,
    financierAddress: String,
    loanAmount: Number,
    outstandingLoanAmount: Number,
    ncbPercentage: { type: Number, min: 0, max: 100, default: 0 },
    ncbYears: { type: Number, min: 0, default: 0 },
    previousInsurer: String,
    previousPolicyNumber: String,
    claimsHistory: [{
      claimNumber: String,
      claimDate: Date,
      claimAmount: Number,
      claimType: String,
      settledAmount: Number
    }],
    modifications: [{
      type: String,
      description: String,
      value: Number,
      approved: { type: Boolean, default: false }
    }],
    safetyFeatures: [String],
    antiTheftDevices: [String],
    driverDetails: {
      licenseNumber: String,
      licenseType: String,
      licenseIssueDate: Date,
      licenseExpiryDate: Date,
      yearsOfExperience: Number,
      dateOfBirth: Date,
      gender: String
    },
    additionalDrivers: [{
      name: String,
      licenseNumber: String,
      dateOfBirth: Date,
      relationToPolicyholder: String
    }]
  },

  // Risk Details - Property (Enhanced)
  riskDetailsProperty: {
    propertyType: {
      type: String,
      enum: ["residential", "commercial", "industrial", "agricultural", "mixed_use"],
      required: function () { return this.lineOfBusiness === 'property'; }
    },
    constructionType: {
      type: String,
      enum: ["concrete", "wood", "steel", "brick", "mixed", "traditional"],
      required: function () { return this.lineOfBusiness === 'property'; }
    },
    roofType: {
      type: String,
      enum: ["concrete", "tiles", "metal", "asbestos", "thatch"]
    },
    yearBuilt: { type: Number, min: 1800, max: new Date().getFullYear() },
    yearRenovated: Number,
    stories: { type: Number, min: 1, default: 1 },
    basement: { type: Boolean, default: false },
    attic: { type: Boolean, default: false },
    areaSqm: { type: Number, min: 1 },
    plotSizeSqm: Number,
    occupancyType: {
      type: String,
      enum: ["owner_occupied", "tenant_occupied", "vacant", "seasonal"]
    },
    occupancyDetails: String,
    businessType: String, // For commercial properties
    numberOfEmployees: Number,
    annualRevenue: Number,

    // Location Details
    location: {
      region: { type: String, required: function () { return this.lineOfBusiness === 'property'; } },
      city: { type: String, required: function () { return this.lineOfBusiness === 'property'; } },
      subCity: String,
      woreda: String,
      kebele: String,
      houseNumber: String,
      streetName: String,
      landmark: String,
      geoCoordinates: {
        latitude: { type: Number, min: -90, max: 90 },
        longitude: { type: Number, min: -180, max: 180 }
      },
      floodZone: { type: Boolean, default: false },
      earthquakeZone: { type: String, enum: ["low", "medium", "high"] },
      windZone: { type: String, enum: ["low", "medium", "high"] }
    },

    // Security Features
    securityFeatures: [{
      type: {
        type: String,
        enum: ["alarm_system", "cctv", "security_guards", "fire_extinguishers", "sprinkler_system", "smoke_detectors", "burglar_proofing", "fencing"]
      },
      description: String,
      isInstalled: { type: Boolean, default: true },
      lastChecked: Date
    }],

    // Property Contents
    contents: {
      totalValue: { type: Number, default: 0 },
      breakdown: [{
        category: String,
        value: Number,
        description: String
      }]
    },

    // Outbuildings
    outbuildings: [{
      type: String,
      constructionType: String,
      areaSqm: Number,
      value: Number
    }],

    // Previous Claims
    claimsHistory: [{
      claimNumber: String,
      claimDate: Date,
      claimAmount: Number,
      claimType: String,
      settledAmount: Number
    }]
  },

  // Risk Details - Marine (Enhanced)
  riskDetailsMarine: {
    cargoType: {
      type: String,
      enum: ["general_cargo", "containerized", "bulk", "liquid", "perishable", "hazardous", "valuables"],
      required: function () { return this.lineOfBusiness === 'marine'; }
    },
    voyageDetails: {
      from: {
        port: { type: String, required: function () { return this.lineOfBusiness === 'marine'; } },
        country: { type: String, required: function () { return this.lineOfBusiness === 'marine'; } }
      },
      to: {
        port: { type: String, required: function () { return this.lineOfBusiness === 'marine'; } },
        country: { type: String, required: function () { return this.lineOfBusiness === 'marine'; } }
      },
      transitPorts: [{
        port: String,
        country: String,
        purpose: String
      }],
      voyageType: {
        type: String,
        enum: ["import", "export", "transit", "coastal", "international"],
        required: function () { return this.lineOfBusiness === 'marine'; }
      }
    },
    transportDetails: {
      transportMode: {
        type: String,
        enum: ["sea", "air", "road", "rail", "multimodal"],
        required: function () { return this.lineOfBusiness === 'marine'; }
      },
      vesselName: String,
      vesselType: String,
      imoNumber: String,
      flag: String,
      yearBuilt: Number,
      grossTonnage: Number,
      carrierName: String,
      billOfLadingNumber: String,
      containerNumber: String,
      airwayBillNumber: String
    },
    cargoDetails: {
      description: { type: String, required: function () { return this.lineOfBusiness === 'marine'; } },
      quantity: Number,
      unit: String,
      invoiceValue: { type: Number, required: function () { return this.lineOfBusiness === 'marine'; } },
      currency: { type: String, default: "ETB" },
      weight: Number,
      volume: Number,
      packagingMethod: {
        type: String,
        enum: ["boxed", "crated", "bulk", "containerized", "drum", "palletized"]
      },
      marksAndNumbers: String,
      hazardousClass: String,
      temperatureControlled: { type: Boolean, default: false },
      temperatureRange: String
    },
    insuranceType: {
      type: String,
      enum: ["cargo", "hull", "liability", "freight", "combined"],
      required: function () { return this.lineOfBusiness === 'marine'; }
    },
    coverageConditions: {
      instituteClause: String,
      valuationBasis: {
        type: String,
        enum: ["invoice_value", "market_value", "agreed_value", "cif", "cif_plus"],
        default: "invoice_value"
      },
      excessAmount: Number,
      deductiblePercentage: Number
    }
  },

  // Risk Details - Engineering (Enhanced)
  riskDetailsEngineering: {
    contractType: {
      type: String,
      enum: ["construction", "erection", "maintenance", "repair", "testing", "commissioning"],
      required: function () { return this.lineOfBusiness === 'engineering'; }
    },
    contractTitle: { type: String, required: function () { return this.lineOfBusiness === 'engineering'; } },
    contractNumber: String,
    contractValue: { type: Number, required: function () { return this.lineOfBusiness === 'engineering'; } },
    contractCurrency: { type: String, default: "ETB" },
    contractStartDate: Date,
    contractEndDate: Date,
    durationMonths: Number,
    maintenancePeriodMonths: Number,

    projectDetails: {
      projectType: {
        type: String,
        enum: ["building", "road", "bridge", "dam", "pipeline", "industrial_plant", "machinery", "equipment"]
      },
      projectLocation: {
        region: String,
        city: String,
        coordinates: {
          latitude: Number,
          longitude: Number
        }
      },
      siteConditions: String,
      soilType: String,
      seismicZone: String
    },

    contractorDetails: {
      name: { type: String, required: function () { return this.lineOfBusiness === 'engineering'; } },
      licenseNumber: String,
      experienceYears: Number,
      previousProjects: Number,
      financialCapacity: Number
    },

    equipmentDetails: [{
      type: String,
      make: String,
      model: String,
      year: Number,
      value: Number,
      serialNumber: String
    }],

    thirdPartyLiability: {
      limit: Number,
      excess: Number
    },

    professionalIndemnity: {
      limit: Number,
      retroactiveDate: Date
    }
  },

  // Risk Details - Bonds/Guarantees (Enhanced)
  riskDetailsBond: {
    bondType: {
      type: String,
      enum: ["performance_bond", "bid_bond", "advance_payment_bond", "maintenance_bond", "customs_bond", "court_bond"],
      required: function () { return this.lineOfBusiness === 'bonds'; }
    },
    bondForm: {
      type: String,
      enum: ["unconditional", "conditional", "on_demand"],
      default: "conditional"
    },
    bondAmount: { type: Number, required: function () { return this.lineOfBusiness === 'bonds'; } },
    bondCurrency: { type: String, default: "ETB" },
    bondPercentage: Number, // Percentage of contract value

    contractDetails: {
      contractTitle: String,
      contractValue: Number,
      contractNumber: String,
      contractDate: Date,
      contractDuration: Number
    },

    principalDetails: {
      name: { type: String, required: function () { return this.lineOfBusiness === 'bonds'; } },
      address: String,
      contactPerson: String,
      phone: String,
      email: String
    },

    obligeeDetails: {
      name: { type: String, required: function () { return this.lineOfBusiness === 'bonds'; } },
      address: String,
      contactPerson: String,
      phone: String,
      email: String
    },

    suretyDetails: {
      name: String,
      licenseNumber: String,
      creditRating: String
    },

    claimHistory: [{
      claimDate: Date,
      claimAmount: Number,
      claimReason: String,
      settlementAmount: Number,
      settlementDate: Date
    }]
  },

  // Risk Details - Money/Financial Loss (Enhanced)
  riskDetailsMoney: {
    businessType: {
      type: String,
      enum: ["retail", "wholesale", "manufacturing", "services", "financial", "other"],
      required: function () { return this.lineOfBusiness === 'pecuniary'; }
    },
    businessNature: String,
    annualTurnover: Number,
    numberOfEmployees: Number,

    moneyLimits: {
      cashInTransit: {
        singleCarryingLimit: Number,
        annualAggregateLimit: Number
      },
      cashInSafe: {
        limit: Number,
        safeType: String,
        safeRating: String
      },
      cashInPremises: {
        limit: Number,
        afterHoursLimit: Number
      },
      moneyOnCounter: {
        limit: Number
      }
    },

    securityMeasures: [{
      type: String,
      description: String,
      effectiveness: {
        type: String,
        enum: ["low", "medium", "high"]
      }
    }],

    previousLosses: [{
      date: Date,
      amount: Number,
      type: String,
      circumstances: String
    }]
  },

  // Risk Details - Life Assurance (Enhanced)
  riskDetailsLife: {
    lifeAssured: {
      name: String,
      dateOfBirth: { type: Date, required: function () { return this.lineOfBusiness === 'life'; } },
      gender: { type: String, enum: ["male", "female"], required: function () { return this.lineOfBusiness === 'life'; } },
      occupation: String,
      annualIncome: Number,
      nationality: String
    },

    coverageDetails: {
      sumAssured: { type: Number, required: function () { return this.lineOfBusiness === 'life'; } },
      termYears: Number,
      premiumType: {
        type: String,
        enum: ["whole_life", "term_life", "endowment", "annuity"],
        required: function () { return this.lineOfBusiness === 'life'; }
      },
      paymentFrequency: {
        type: String,
        enum: ["single", "monthly", "quarterly", "semi_annual", "annual"],
        default: "annual"
      }
    },

    healthDeclaration: {
      smoker: { type: Boolean, default: false },
      alcoholConsumption: {
        type: String,
        enum: ["none", "moderate", "heavy"]
      },
      medicalConditions: [{
        condition: String,
        diagnosisDate: Date,
        treatment: String,
        currentStatus: String
      }],
      familyMedicalHistory: [{
        relation: String,
        condition: String,
        ageAtDiagnosis: Number
      }],
      heightCm: Number,
      weightKg: Number,
      bmi: Number
    },

    beneficiaryDetails: [{
      name: { type: String, required: function () { return this.lineOfBusiness === 'life'; } },
      relationship: { type: String, required: function () { return this.lineOfBusiness === 'life'; } },
      dateOfBirth: Date,
      percentage: { type: Number, min: 0, max: 100, required: function () { return this.lineOfBusiness === 'life'; } },
      contactDetails: {
        phone: String,
        email: String,
        address: String
      }
    }],

    nomineeDetails: {
      name: String,
      relationship: String,
      contactDetails: {
        phone: String,
        email: String,
        address: String
      }
    }
  },

  // Risk Details - Medical/Health (Enhanced)
  riskDetailsMedical: {
    planType: {
      type: String,
      enum: ["individual", "family", "group"],
      required: function () { return this.lineOfBusiness === 'medical'; }
    },
    coverageType: {
      type: String,
      enum: ["comprehensive", "basic", "critical_illness", "hospital_cash"],
      required: function () { return this.lineOfBusiness === 'medical'; }
    },

    insuredPersons: [{
      name: String,
      relationship: {
        type: String,
        enum: ["self", "spouse", "child", "parent", "sibling"]
      },
      dateOfBirth: Date,
      gender: String,
      occupation: String,
      medicalHistory: [{
        condition: String,
        diagnosisDate: Date,
        treatment: String
      }]
    }],

    coverageLimits: {
      annualLimit: Number,
      perIncidentLimit: Number,
      deductible: Number,
      coPayment: Number,
      maternityCoverage: { type: Boolean, default: false },
      dentalCoverage: { type: Boolean, default: false },
      opticalCoverage: { type: Boolean, default: false }
    },

    networkProviders: [{
      providerName: String,
      providerType: {
        type: String,
        enum: ["hospital", "clinic", "pharmacy", "diagnostic_center"]
      },
      location: String,
      inNetwork: { type: Boolean, default: true }
    }],

    preExistingConditions: {
      covered: { type: Boolean, default: false },
      waitingPeriod: Number, // months
      exclusions: [String]
    }
  },

  // Risk Details - Travel (Enhanced)
  riskDetailsTravel: {
    tripType: {
      type: String,
      enum: ["single_trip", "annual_multi_trip", "long_stay"],
      required: function () { return this.lineOfBusiness === 'travel'; }
    },
    travelPurpose: {
      type: String,
      enum: ["leisure", "business", "education", "medical", "religious"],
      required: function () { return this.lineOfBusiness === 'travel'; }
    },

    travelDetails: {
      departureDate: { type: Date, required: function () { return this.lineOfBusiness === 'travel'; } },
      returnDate: { type: Date, required: function () { return this.lineOfBusiness === 'travel'; } },
      departureCountry: { type: String, required: function () { return this.lineOfBusiness === 'travel'; } },
      destinationCountries: [{ type: String, required: function () { return this.lineOfBusiness === 'travel'; } }],
      transportationMode: {
        type: String,
        enum: ["air", "sea", "road", "rail"],
        required: function () { return this.lineOfBusiness === 'travel'; }
      },
      airline: String,
      ticketNumber: String
    },

    travelerDetails: [{
      name: String,
      dateOfBirth: Date,
      relationship: String,
      passportNumber: String,
      passportExpiry: Date
    }],

    coverageOptions: {
      medicalExpenses: { type: Boolean, default: true },
      tripCancellation: { type: Boolean, default: true },
      tripInterruption: { type: Boolean, default: true },
      baggageLoss: { type: Boolean, default: true },
      personalLiability: { type: Boolean, default: true },
      adventureSports: { type: Boolean, default: false }
    },

    coverageLimits: {
      medicalExpenses: Number,
      tripCancellation: Number,
      baggageLoss: Number,
      personalLiability: Number
    }
  },

  // Claims History and Performance
  claimsHistory: [{
    claimId: { type: mongoose.Schema.Types.ObjectId, ref: "Claim" },
    claimNumber: String,
    claimDate: Date,
    incidentDate: Date,
    claimAmount: Number,
    settledAmount: Number,
    claimStatus: String,
    claimType: String
  }],

  // History & Audit
  endorsements: [modificationSchema],

  auditTrail: [{
    action: {
      type: String,
      enum: ["created", "updated", "status_changed", "endorsed", "renewed", "cancelled", "payment_received", "claim_filed"]
    },
    timestamp: { type: Date, default: Date.now },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    previousValues: mongoose.Schema.Types.Mixed,
    newValues: mongoose.Schema.Types.Mixed,
    ipAddress: String,
    userAgent: String,
    reason: String
  }],

  // Documents Management
  documents: [{
    documentId: String,
    category: {
      type: String,
      enum: ["proposal", "policy_schedule", "certificate", "endorsement", "id_card", "inspection_report", "kyc", "invoice", "receipt", "claim_form"]
    },
    name: String,
    originalName: String,
    url: String,
    publicId: String, // For cloud storage
    mimeType: String,
    size: Number,
    uploadedAt: { type: Date, default: Date.now },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    version: { type: Number, default: 1 },
    isActive: { type: Boolean, default: true },
    expiryDate: Date,
    tags: [String]
  }],

  // Notes and Communication
  notes: [{
    noteId: String,
    content: { type: String, required: true },
    category: {
      type: String,
      enum: ["general", "underwriting", "claims", "renewal", "cancellation"],
      default: "general"
    },
    author: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    createdAt: { type: Date, default: Date.now },
    updatedAt: Date,
    isPrivate: { type: Boolean, default: true },
    isImportant: { type: Boolean, default: false },
    tags: [String],
    attachments: [{
      name: String,
      url: String,
      uploadedAt: { type: Date, default: Date.now }
    }]
  }],

  // Communication History
  communications: [{
    type: {
      type: String,
      enum: ["email", "sms", "phone", "meeting", "letter"]
    },
    direction: {
      type: String,
      enum: ["inbound", "outbound"]
    },
    subject: String,
    content: String,
    timestamp: { type: Date, default: Date.now },
    agent: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    duration: Number, // For calls
    outcome: String,
    followUpRequired: { type: Boolean, default: false },
    followUpDate: Date
  }],

  // Renewals
  renewalHistory: [{
    renewalDate: Date,
    previousExpiryDate: Date,
    newExpiryDate: Date,
    renewalPremium: Number,
    renewalReason: String,
    renewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" }
  }],

  // Cancellation Details
  cancellationDetails: {
    cancellationDate: Date,
    cancellationReason: {
      type: String,
      enum: ["customer_request", "non_payment", "fraud", "death", "other"]
    },
    cancellationType: {
      type: String,
      enum: ["immediate", "end_of_period", "mid_term"]
    },
    refundAmount: Number,
    refundProcessed: { type: Boolean, default: false },
    refundDate: Date,
    cancelledBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" }
  },

  // Compliance and Regulatory
  compliance: {
    regulatoryApproval: {
      required: { type: Boolean, default: false },
      obtained: { type: Boolean, default: false },
      obtainedDate: Date,
      referenceNumber: String
    },
    sanctionsCheck: {
      performed: { type: Boolean, default: false },
      performedDate: Date,
      result: {
        type: String,
        enum: ["clear", "hit", "pending"],
        default: "pending"
      },
      details: String
    },
    antiMoneyLaundering: {
      checked: { type: Boolean, default: false },
      checkedDate: Date,
      result: String
    }
  },

  // Integration and External Systems
  integrations: {
    externalPolicyId: String,
    reinsuranceReference: String,
    brokerReference: String,
    thirdPartyIds: {
      salesforce: String,
      hubspot: String,
      accounting: String
    },
    apiReferences: [{
      system: String,
      referenceId: String,
      lastSync: Date
    }]
  },

  // Metadata
  metadata: {
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    source: { type: String, enum: ["web", "mobile", "api", "email", "phone"], default: "web" },
    version: { type: Number, default: 1 },
    migratedFrom: String,
    importBatch: String,
    businessUnit: String,
    department: String,
    // Proposal Tracking
    proposedNetPremium: Number,
    proposalDate: Date,
    proposalReason: String,
    proposedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },

    tags: [String],
    customFields: mongoose.Schema.Types.Mixed
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true },
  collection: "policies"
});

// Indexes for performance
policySchema.index({ customerId: 1, status: 1 });
policySchema.index({ agentId: 1, status: 1 });
policySchema.index({ lineOfBusiness: 1, status: 1 });
policySchema.index({ inceptionDate: 1, expiryDate: 1 });
policySchema.index({ 'riskDetailsProperty.location.city': 1 });
policySchema.index({ createdAt: -1 });
policySchema.index({ expiryDate: 1 });
policySchema.index({ status: 1, expiryDate: 1 });

// Virtuals
policySchema.virtual('policyAgeDays').get(function () {
  return Math.ceil((Date.now() - this.inceptionDate) / (1000 * 60 * 60 * 24));
});

policySchema.virtual('daysToExpiry').get(function () {
  return Math.ceil((this.expiryDate - Date.now()) / (1000 * 60 * 60 * 24));
});

policySchema.virtual('isRenewalDue').get(function () {
  const daysToExpiry = this.daysToExpiry;
  return daysToExpiry <= 30 && daysToExpiry > 0;
});

policySchema.virtual('isExpired').get(function () {
  return this.expiryDate < new Date();
});

policySchema.virtual('isActive').get(function () {
  return this.status === 'active' && !this.isExpired;
});

policySchema.virtual('totalClaims').get(function () {
  return (this.claimsHistory || []).length;
});

policySchema.virtual('totalClaimAmount').get(function () {
  return (this.claimsHistory || []).reduce((total, claim) => total + (claim.settledAmount || 0), 0);
});

policySchema.virtual('lossRatio').get(function () {
  const totalPaid = this.premiumBreakdown?.totalPaid || 0;
  if (totalPaid === 0) return 0;
  return (this.totalClaimAmount / totalPaid) * 100;
});

policySchema.virtual('daysActive').get(function () {
  if (!this.inceptionDate) return 0;
  const endDate = this.isExpired ? (this.expiryDate || new Date()) : new Date();
  return Math.ceil((endDate - this.inceptionDate) / (1000 * 60 * 60 * 24));
});

policySchema.virtual('premiumPerDay').get(function () {
  const days = this.daysActive;
  if (days === 0) return 0;
  return (this.premiumBreakdown?.totalPaid || 0) / days;
});

// Pre-save middleware
policySchema.pre('save', async function () {
  // Auto-generate policy number if not provided
  if (!this.policyNumber && this.isNew) {
    const year = new Date().getFullYear();
    const lobCode = this.lineOfBusiness.substring(0, 2).toUpperCase();
    const sequence = Math.floor(Math.random() * 1000000).toString().padStart(6, '0');
    this.policyNumber = `${lobCode}-${year}-${sequence}`;
  }

  // Set effective date to inception date if not provided
  if (!this.effectiveDate) {
    this.effectiveDate = this.inceptionDate;
  }

  // Calculate outstanding balance
  this.premiumBreakdown.outstandingBalance = this.premiumBreakdown.totalPayable - this.premiumBreakdown.totalPaid;

  // Update status changed timestamp
  if (this.isModified('status')) {
    this.statusChangedAt = new Date();
  }

  // Add audit trail entry
  if (!this.isNew && this.isModified()) {
    const changes = {};
    this.modifiedPaths().forEach(path => {
      changes[path] = this.get(path);
    });

    this.auditTrail.push({
      action: 'updated',
      timestamp: new Date(),
      userId: this.metadata.updatedBy,
      newValues: changes
    });
  }
});

// Instance methods
policySchema.methods.generateEndorsement = function (endorsementData) {
  const endorsementId = `END-${this.policyNumber}-${this.endorsements.length + 1}`;
  const endorsement = {
    modificationId: endorsementId,
    type: endorsementData.type,
    description: endorsementData.description,
    reason: endorsementData.reason,
    premiumAdjustment: endorsementData.premiumAdjustment || 0,
    sumInsuredAdjustment: endorsementData.sumInsuredAdjustment || 0,
    issuedBy: endorsementData.issuedBy,
    effectiveDate: endorsementData.effectiveDate || new Date(),
    oldValues: endorsementData.oldValues,
    newValues: endorsementData.newValues,
    status: 'approved'
  };

  this.endorsements.push(endorsement);
  return endorsement;
};

policySchema.methods.calculateRenewalPremium = function (options = {}) {
  // Base calculation on current premium with adjustments
  let renewalPremium = this.premiumBreakdown.grossPremium;

  // Apply inflation adjustment
  if (options.inflationRate) {
    renewalPremium *= (1 + options.inflationRate);
  }

  // Apply experience adjustment based on claims
  const lossRatio = this.lossRatio;
  if (lossRatio > 50) {
    renewalPremium *= 1.1; // 10% increase for poor experience
  } else if (lossRatio < 20) {
    renewalPremium *= 0.9; // 10% decrease for good experience
  }

  // Apply NCB for motor policies
  if (this.lineOfBusiness === 'motor' && this.riskDetailsMotor) {
    const ncbYears = (this.riskDetailsMotor.ncbYears || 0) + 1; // Add one year
    const ncbDiscount = Math.min(ncbYears * 0.1, 0.5); // Max 50% NCB
    renewalPremium *= (1 - ncbDiscount);
  }

  return {
    netPremium: renewalPremium,
    grossPremium: renewalPremium,
    estimatedTotal: renewalPremium + this.premiumBreakdown.taxes.vat + this.premiumBreakdown.fees.adminFee
  };
};

policySchema.methods.createRenewal = function (renewalData) {
  const renewal = {
    renewalDate: new Date(),
    previousExpiryDate: this.expiryDate,
    newExpiryDate: renewalData.newExpiryDate,
    renewalPremium: renewalData.renewalPremium,
    renewalReason: renewalData.reason || 'Annual Renewal',
    renewedBy: renewalData.renewedBy
  };

  this.renewalHistory.push(renewal);
  this.expiryDate = renewalData.newExpiryDate;
  this.renewalNumber += 1;
  this.lastRenewalDate = renewal.renewalDate;

  return renewal;
};

policySchema.methods.cancel = function (cancellationData) {
  this.status = 'cancelled';
  this.cancellationDetails = {
    cancellationDate: new Date(),
    cancellationReason: cancellationData.reason,
    cancellationType: cancellationData.type,
    refundAmount: cancellationData.refundAmount,
    cancelledBy: cancellationData.cancelledBy
  };

  return this.save();
};

policySchema.methods.addPayment = function (paymentData) {
  this.premiumBreakdown.totalPaid += paymentData.amount;

  // Update installment status if applicable
  if (paymentData.installmentNumber && this.paymentPlan.installments[paymentData.installmentNumber - 1]) {
    this.paymentPlan.installments[paymentData.installmentNumber - 1].status = 'paid';
    this.paymentPlan.installments[paymentData.installmentNumber - 1].paymentDate = new Date();
    this.paymentPlan.installments[paymentData.installmentNumber - 1].paymentRef = paymentData.paymentRef;
  }

  // Update policy status if fully paid
  if (this.premiumBreakdown.totalPaid >= this.premiumBreakdown.totalPayable) {
    this.status = 'active';
  }

  return this.save();
};

policySchema.methods.addClaim = function (claimData) {
  this.claimsHistory.push({
    claimId: claimData.claimId,
    claimNumber: claimData.claimNumber,
    claimDate: new Date(),
    incidentDate: claimData.incidentDate,
    claimAmount: claimData.claimAmount,
    settledAmount: 0,
    claimStatus: 'submitted',
    claimType: claimData.claimType
  });

  return this.save();
};

policySchema.methods.updateClaim = function (claimId, updateData) {
  const claimIndex = this.claimsHistory.findIndex(claim => claim.claimId.toString() === claimId.toString());
  if (claimIndex >= 0) {
    Object.assign(this.claimsHistory[claimIndex], updateData);
    return this.save();
  }
  return this;
};

policySchema.methods.addNote = function (noteData) {
  const noteId = `NOTE-${this.policyNumber}-${this.notes.length + 1}`;
  this.notes.push({
    noteId,
    content: noteData.content,
    category: noteData.category,
    author: noteData.author,
    isPrivate: noteData.isPrivate,
    isImportant: noteData.isImportant,
    tags: noteData.tags
  });

  return this.save();
};

policySchema.methods.addCommunication = function (commData) {
  this.communications.push({
    type: commData.type,
    direction: commData.direction,
    subject: commData.subject,
    content: commData.content,
    timestamp: new Date(),
    agent: commData.agent,
    duration: commData.duration,
    outcome: commData.outcome,
    followUpRequired: commData.followUpRequired,
    followUpDate: commData.followUpDate
  });

  return this.save();
};

policySchema.methods.getOutstandingInstallments = function () {
  return this.paymentPlan.installments.filter(installment => installment.status === 'pending');
};

policySchema.methods.getNextInstallment = function () {
  const outstanding = this.getOutstandingInstallments();
  return outstanding.length > 0 ? outstanding[0] : null;
};

policySchema.methods.isPaymentOverdue = function () {
  const nextInstallment = this.getNextInstallment();
  if (!nextInstallment) return false;

  const gracePeriodEnd = moment(nextInstallment.dueDate).add(this.paymentPlan.gracePeriod, 'days');
  return moment().isAfter(gracePeriodEnd);
};

policySchema.methods.calculateLateFees = function () {
  const overdueInstallments = this.paymentPlan.installments.filter(
    installment => installment.status === 'pending' && moment(installment.dueDate).isBefore(moment())
  );

  let totalLateFees = 0;
  overdueInstallments.forEach(installment => {
    const daysOverdue = moment().diff(moment(installment.dueDate), 'days');
    if (this.paymentPlan.latePaymentPolicy.feeType === 'percentage') {
      installment.latePaymentFee = installment.amount * this.paymentPlan.latePaymentPolicy.feeAmount * Math.min(daysOverdue, 30);
    } else {
      installment.latePaymentFee = this.paymentPlan.latePaymentPolicy.feeAmount;
    }

    if (this.paymentPlan.latePaymentPolicy.maxLateFee) {
      installment.latePaymentFee = Math.min(installment.latePaymentFee, this.paymentPlan.latePaymentPolicy.maxLateFee);
    }

    totalLateFees += installment.latePaymentFee;
  });

  return totalLateFees;
};

policySchema.methods.generatePolicyDocument = function () {
  // This would generate a policy schedule document
  // Implementation would depend on PDF generation library
  return {
    policyNumber: this.policyNumber,
    customerName: '', // Would be populated from customer data
    coverages: this.coverages,
    exclusions: this.exclusions,
    conditions: this.conditions,
    premium: this.premiumBreakdown,
    generatedAt: new Date()
  };
};

policySchema.methods.exportData = function (fields = []) {
  const exportableData = {
    basicInfo: {
      policyNumber: this.policyNumber,
      lineOfBusiness: this.lineOfBusiness,
      status: this.status,
      inceptionDate: this.inceptionDate,
      expiryDate: this.expiryDate,
      sumInsured: this.sumInsured
    }
  };

  if (fields.includes('financial')) {
    exportableData.financial = this.premiumBreakdown;
  }

  if (fields.includes('risk_details')) {
    exportableData.riskDetails = {};
    if (this.riskDetailsMotor) exportableData.riskDetails.motor = this.riskDetailsMotor;
    if (this.riskDetailsProperty) exportableData.riskDetails.property = this.riskDetailsProperty;
    if (this.riskDetailsMarine) exportableData.riskDetails.marine = this.riskDetailsMarine;
    // Add other risk details as needed
  }

  if (fields.includes('claims')) {
    exportableData.claims = this.claimsHistory;
  }

  return exportableData;
};

// Static methods
policySchema.statics.generatePolicyNumber = function (lineOfBusiness, year = null) {
  year = year || new Date().getFullYear();
  const lobCode = lineOfBusiness.substring(0, 2).toUpperCase();
  const sequence = Math.floor(Math.random() * 1000000).toString().padStart(6, '0');
  return `${lobCode}-${year}-${sequence}`;
};

policySchema.statics.findActivePolicies = function (customerId = null) {
  const query = {
    status: 'active',
    expiryDate: { $gte: new Date() }
  };

  if (customerId) {
    query.customerId = customerId;
  }

  return this.find(query);
};

policySchema.statics.findExpiringSoon = function (days = 30) {
  const expiryDate = moment().add(days, 'days').toDate();
  return this.find({
    status: 'active',
    expiryDate: { $lte: expiryDate, $gte: new Date() }
  });
};

policySchema.statics.getPolicyStats = async function (filters = {}) {
  const matchStage = {};
  if (filters.lineOfBusiness) matchStage.lineOfBusiness = filters.lineOfBusiness;
  if (filters.status) matchStage.status = filters.status;
  if (filters.customerId) matchStage.customerId = filters.customerId;

  const stats = await this.aggregate([
    { $match: matchStage },
    {
      $group: {
        _id: null,
        totalPolicies: { $sum: 1 },
        activePolicies: { $sum: { $cond: ['$status', 'active', 1, 0] } },
        totalSumInsured: { $sum: '$sumInsured' },
        totalPremium: { $sum: '$premiumBreakdown.totalPayable' },
        totalPaid: { $sum: '$premiumBreakdown.totalPaid' }
      }
    }
  ]);

  return stats[0] || {
    totalPolicies: 0,
    activePolicies: 0,
    totalSumInsured: 0,
    totalPremium: 0,
    totalPaid: 0
  };
};

policySchema.statics.searchPolicies = function (searchTerm, filters = {}) {
  const query = {
    $and: [
      {
        $or: [
          { policyNumber: new RegExp(searchTerm, 'i') },
          { 'riskDetailsMotor.plateNumber': new RegExp(searchTerm, 'i') },
          { 'riskDetailsMotor.chassisNumber': new RegExp(searchTerm, 'i') }
        ]
      }
    ]
  };

  // Add filters
  if (filters.lineOfBusiness) query.$and.push({ lineOfBusiness: filters.lineOfBusiness });
  if (filters.status) query.$and.push({ status: filters.status });
  if (filters.customerId) query.$and.push({ customerId: filters.customerId });

  return this.find(query).limit(50);
};

policySchema.plugin(mongoosePaginate);

export default mongoose.model("Policy", policySchema);
