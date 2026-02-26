export interface MaterialGrade {
  ID: number;
  Name: string;
  DensityFactor: number;
}

export interface MaterialPrice {
  ID: number;
  GradeID: number;
  Process: string;
  Price: number;
}

export interface CustomerType {
  ID: number;
  TypeName: string;
  PriceMultiplier: number;
}

export interface PaymentTerm {
  ID: number;
  TermName: string;
  PremiumMultiplier: number;
}

export interface QuoteItem {
  id: string;
  GradeID: number;
  Shape: 'Flat' | 'Round';
  Length: number;
  Width: number;
  Thickness: number;
  Diameter: number;
  Process: 'Forged' | 'Rolled' | 'Machined';
  IsCutToSize: boolean;
  Pieces: number;
  TheoreticalWeight: number;
  BilledWeight: number;
  BasePrice: number;
  FinalUnitPrice: number;
  CuttingCharge: number;
  TotalPrice: number;
  WeightWarning?: boolean;
}

export interface Quote {
  ID?: number;
  CustomerName: string;
  CustomerTypeID: number;
  PaymentTermID: number;
  TotalWeight: number;
  TotalAmount: number;
  Status: string;
  Items: QuoteItem[];
}
