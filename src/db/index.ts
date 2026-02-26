import Database from "better-sqlite3";
import path from "path";

const dbPath = path.resolve(process.cwd(), "cpq.db");
export const db = new Database(dbPath);

// Initialize schema
db.exec(`
  DROP TABLE IF EXISTS QuoteItems;
  DROP TABLE IF EXISTS Quotes;
  DROP TABLE IF EXISTS Customers;
  DROP TABLE IF EXISTS Locations;
  DROP TABLE IF EXISTS PaymentTerms;
  DROP TABLE IF EXISTS CustomerTypes;
  DROP TABLE IF EXISTS MaterialPrices;
  DROP TABLE IF EXISTS MaterialGrades;

  CREATE TABLE MaterialGrades (
    ID INTEGER PRIMARY KEY AUTOINCREMENT,
    Name TEXT NOT NULL,
    DensityFactor REAL NOT NULL
  );

  CREATE TABLE MaterialPrices (
    ID INTEGER PRIMARY KEY AUTOINCREMENT,
    GradeID INTEGER,
    Process TEXT NOT NULL,
    Price REAL NOT NULL,
    FOREIGN KEY(GradeID) REFERENCES MaterialGrades(ID)
  );

  CREATE TABLE CustomerTypes (
    ID INTEGER PRIMARY KEY AUTOINCREMENT,
    TypeName TEXT NOT NULL,
    PriceMultiplier REAL NOT NULL
  );

  CREATE TABLE PaymentTerms (
    ID INTEGER PRIMARY KEY AUTOINCREMENT,
    TermName TEXT NOT NULL,
    PremiumMultiplier REAL NOT NULL
  );

  CREATE TABLE Quotes (
    ID INTEGER PRIMARY KEY AUTOINCREMENT,
    CustomerName TEXT,
    CustomerTypeID INTEGER,
    PaymentTermID INTEGER,
    TotalWeight REAL NOT NULL,
    TotalAmount REAL NOT NULL,
    Status TEXT NOT NULL,
    CreatedAt DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE QuoteItems (
    ID INTEGER PRIMARY KEY AUTOINCREMENT,
    QuoteID INTEGER,
    GradeID INTEGER,
    Shape TEXT NOT NULL,
    Length REAL,
    Width REAL,
    Thickness REAL,
    Diameter REAL,
    Process TEXT NOT NULL,
    IsCutToSize INTEGER NOT NULL,
    Pieces INTEGER NOT NULL,
    TheoreticalWeight REAL NOT NULL,
    BilledWeight REAL NOT NULL,
    BasePrice REAL NOT NULL,
    FinalUnitPrice REAL NOT NULL,
    CuttingCharge REAL NOT NULL,
    TotalPrice REAL NOT NULL,
    FOREIGN KEY(QuoteID) REFERENCES Quotes(ID),
    FOREIGN KEY(GradeID) REFERENCES MaterialGrades(ID)
  );
`);

// Seed initial data
const insertGrade = db.prepare("INSERT INTO MaterialGrades (Name, DensityFactor) VALUES (?, ?)");
const d2Id = insertGrade.run("D2", 0.00000785).lastInsertRowid;
const d3Id = insertGrade.run("D3", 0.00000785).lastInsertRowid;
const h13Id = insertGrade.run("H13", 0.00000780).lastInsertRowid;

const insertPrice = db.prepare("INSERT INTO MaterialPrices (GradeID, Process, Price) VALUES (?, ?, ?)");
// D3 Prices
insertPrice.run(d3Id, "Forged", 120);
insertPrice.run(d3Id, "Rolled", 150);
insertPrice.run(d3Id, "Machined", 155);

// D2 Prices
insertPrice.run(d2Id, "Forged", 240);
insertPrice.run(d2Id, "Rolled", 280);
insertPrice.run(d2Id, "Machined", 240);

// H13 Prices
insertPrice.run(h13Id, "Forged", 175);
insertPrice.run(h13Id, "Rolled", 180);
insertPrice.run(h13Id, "Machined", 180);

const insertCustomerType = db.prepare("INSERT INTO CustomerTypes (TypeName, PriceMultiplier) VALUES (?, ?)");
insertCustomerType.run("Local Trader (>500kg)", 1.05);
insertCustomerType.run("Outstation Trader (>500kg)", 1.00);
insertCustomerType.run("Retail (<500kg)", 1.10);

const insertPaymentTerm = db.prepare("INSERT INTO PaymentTerms (TermName, PremiumMultiplier) VALUES (?, ?)");
insertPaymentTerm.run("Cash", 1.00);
insertPaymentTerm.run("1 Month", 1.05);
insertPaymentTerm.run("2 Months", 1.10);

