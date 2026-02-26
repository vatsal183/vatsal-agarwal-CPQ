import express from "express";
import { createServer as createViteServer } from "vite";
import { db } from "./src/db/index.js";

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // API Routes
  app.get("/api/config", (req, res) => {
    const grades = db.prepare("SELECT * FROM MaterialGrades").all();
    const prices = db.prepare("SELECT * FROM MaterialPrices").all();
    const customerTypes = db.prepare("SELECT * FROM CustomerTypes").all();
    const paymentTerms = db.prepare("SELECT * FROM PaymentTerms").all();
    
    res.json({
      grades,
      prices,
      customerTypes,
      paymentTerms
    });
  });

  app.put("/api/material-prices/:id", (req, res) => {
    const { Price } = req.body;
    const { id } = req.params;
    db.prepare("UPDATE MaterialPrices SET Price = ? WHERE ID = ?").run(Price, id);
    res.json({ success: true });
  });

  app.put("/api/customer-types/:id", (req, res) => {
    const { PriceMultiplier } = req.body;
    const { id } = req.params;
    db.prepare("UPDATE CustomerTypes SET PriceMultiplier = ? WHERE ID = ?").run(PriceMultiplier, id);
    res.json({ success: true });
  });

  app.put("/api/payment-terms/:id", (req, res) => {
    const { PremiumMultiplier } = req.body;
    const { id } = req.params;
    db.prepare("UPDATE PaymentTerms SET PremiumMultiplier = ? WHERE ID = ?").run(PremiumMultiplier, id);
    res.json({ success: true });
  });

  app.post("/api/quotes", (req, res) => {
    const { CustomerName, CustomerTypeID, PaymentTermID, TotalWeight, TotalAmount, Status, Items } = req.body;
    
    const insertQuote = db.prepare(`
      INSERT INTO Quotes (CustomerName, CustomerTypeID, PaymentTermID, TotalWeight, TotalAmount, Status)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    
    const insertItem = db.prepare(`
      INSERT INTO QuoteItems (QuoteID, GradeID, Shape, Length, Width, Thickness, Diameter, Process, IsCutToSize, Pieces, TheoreticalWeight, BilledWeight, BasePrice, FinalUnitPrice, CuttingCharge, TotalPrice)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const transaction = db.transaction(() => {
      const quoteInfo = insertQuote.run(CustomerName, CustomerTypeID, PaymentTermID, TotalWeight, TotalAmount, Status);
      const quoteId = quoteInfo.lastInsertRowid;
      
      for (const item of Items) {
        insertItem.run(
          quoteId, item.GradeID, item.Shape, item.Length, item.Width, item.Thickness, item.Diameter, 
          item.Process, item.IsCutToSize ? 1 : 0, item.Pieces, item.TheoreticalWeight, item.BilledWeight, 
          item.BasePrice, item.FinalUnitPrice, item.CuttingCharge, item.TotalPrice
        );
      }
      return quoteId;
    });

    const newQuoteId = transaction();
    res.json({ id: newQuoteId });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static("dist"));
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
