// Monthly PDF report. jsPDF is fetched the first time someone asks for a report.
const JSPDF_URL = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';
const JSPDF_HASH = 'sha384-JcnsjUPPylna1s1fvi1u12X5qjY5OL56iySh75FdtrwhO/SWXgMjoVqcKyIIWOLk';

function loadJsPDF() {
    if (window.jspdf) return Promise.resolve();
    return new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = JSPDF_URL;
        script.integrity = JSPDF_HASH;
        script.crossOrigin = 'anonymous';
        script.onload = resolve;
        script.onerror = () => {
            script.remove();
            reject(new Error('jsPDF did not load'));
        };
        document.head.append(script);
    });
}

async function downloadPDF() {
    await loadJsPDF();
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();

    const now = new Date();
    const { month: currentMonth, year: currentYear } = Budget.monthLabel();

    const incomeItems = Budget.income;
    const expenseItems = Budget.expenses.map(item => ({ ...item, category: item.kind }));
    const { income: totalIncome, expenses: totalExpenses, net: netBalance, cats } = Budget.totals();
    const { needs, wants, savings } = Budget.split;
    const needsTotal = cats.needs.actual;
    const wantsTotal = cats.wants.actual;
    const savingsTotal = cats.savings.actual;

    // Fixed currency formatting function for PDF (removes ₹ symbol to avoid encoding issues)
    function formatCurrencyForPDF(amount) {
        return `Rs. ${amount.toLocaleString('en-IN')}`;
    }

    // Page settings
    const pageHeight = 280; // Usable page height
    const marginBottom = 30; // Bottom margin for footer
    let yPos = 30; // Starting Y position

    // Function to check if new page is needed
    function checkPageBreak(requiredSpace) {
        if (yPos + requiredSpace > pageHeight - marginBottom) {
            doc.addPage();
            yPos = 20; // Reset Y position for new page
            return true;
        }
        return false;
    }

    // Function to add styled heading
    function addStyledHeading(text, size, color = [0, 0, 0], underline = false) {
        checkPageBreak(25);
        doc.setFontSize(size);
        doc.setTextColor(color[0], color[1], color[2]);
        doc.setFont("helvetica", "bold");
        doc.text(text, 20, yPos);
        
        if (underline) {
            const textWidth = doc.getTextWidth(text);
            doc.setDrawColor(color[0], color[1], color[2]);
            doc.setLineWidth(0.5);
            doc.line(20, yPos + 2, 20 + textWidth, yPos + 2);
        }
        
        yPos += 15;
    }

    // Function to add normal text
    function addText(text, size = 12, color = [0, 0, 0], bold = false) {
        checkPageBreak(15);
        doc.setFontSize(size);
        doc.setTextColor(color[0], color[1], color[2]);
        doc.setFont("helvetica", bold ? "bold" : "normal");
        doc.text(text, 20, yPos);
        yPos += 15;
    }

    // Function to add indented text
    function addIndentedText(text, size = 11, color = [0, 0, 0]) {
        checkPageBreak(15);
        doc.setFontSize(size);
        doc.setTextColor(color[0], color[1], color[2]);
        doc.setFont("helvetica", "normal");
        doc.text(text, 25, yPos);
        yPos += 15;
    }

    // PDF Header with styling
    addStyledHeading('MONTHLY BUDGET REPORT', 22, [52, 73, 94], true);
    
    doc.setFontSize(14);
    doc.setTextColor(100, 100, 100);
    doc.setFont("helvetica", "italic");
    doc.text(`${currentMonth} ${currentYear}`, 20, yPos);
    yPos += 25;

    // Summary Section with styled header
    addStyledHeading('FINANCIAL SUMMARY', 18, [41, 128, 185], true);
    
    // Summary with better formatting
    addText(`Total Income: ${formatCurrencyForPDF(totalIncome)}`, 12, [46, 125, 50], true);
    addText(`Total Expenses: ${formatCurrencyForPDF(totalExpenses)}`, 12, [231, 76, 60], true);
    
    // Net balance with color coding
    const balanceColor = netBalance >= 0 ? [46, 125, 50] : [231, 76, 60];
    addText(`Net Balance: ${formatCurrencyForPDF(netBalance)}`, 12, balanceColor, true);
    
    yPos += 10;

    // Income Details with styled header
    addStyledHeading('INCOME DETAILS', 16, [46, 125, 50], true);
    
    if (incomeItems.length > 0) {
        incomeItems.forEach(item => {
            addIndentedText(`• ${item.desc}: ${formatCurrencyForPDF(item.amount)}`);
        });
    } else {
        addIndentedText('No income entries', 11, [128, 128, 128]);
    }

    yPos += 10;

    // Expense Details with styled header
    addStyledHeading('EXPENSE DETAILS', 16, [231, 76, 60], true);

    if (expenseItems.length > 0) {
        // Group expenses by category for better organization
        const expensesByCategory = {
            needs: expenseItems.filter(item => item.category === 'needs'),
            wants: expenseItems.filter(item => item.category === 'wants'),
            savings: expenseItems.filter(item => item.category === 'savings')
        };

        // Display expenses by category
        Object.keys(expensesByCategory).forEach(category => {
            if (expensesByCategory[category].length > 0) {
                const categoryName = category.charAt(0).toUpperCase() + category.slice(1);
                addText(`${categoryName}:`, 12, [0, 0, 0], true);
                
                expensesByCategory[category].forEach(item => {
                    addIndentedText(`• ${item.desc}: ${formatCurrencyForPDF(item.amount)}`);
                });
                yPos += 5;
            }
        });
    } else {
        addIndentedText('No expense entries', 11, [128, 128, 128]);
    }

    yPos += 10;

    // Budget Goals Analysis with styled header
    addStyledHeading(`BUDGET GOALS ANALYSIS (${needs}/${wants}/${savings} Rule)`, 16, [255, 152, 0], true);

    const needsGoal = cats.needs.goal;
    const wantsGoal = cats.wants.goal;
    const savingsGoal = cats.savings.goal;

    // Needs analysis
    const needsPercentage = cats.needs.percent;
    addText(`Needs (${needs}% Goal):`, 12, [0, 0, 0], true);
    addIndentedText(`Target: ${formatCurrencyForPDF(needsGoal)}`);
    addIndentedText(`Actual: ${formatCurrencyForPDF(needsTotal)} (${needsPercentage}%)`);
    addIndentedText(`Status: ${needsTotal <= needsGoal ? 'Within Budget' : 'Over Budget'}`, 11, needsTotal <= needsGoal ? [46, 125, 50] : [231, 76, 60]);
    
    yPos += 5;

    // Wants analysis
    const wantsPercentage = cats.wants.percent;
    addText(`Wants (${wants}% Goal):`, 12, [0, 0, 0], true);
    addIndentedText(`Target: ${formatCurrencyForPDF(wantsGoal)}`);
    addIndentedText(`Actual: ${formatCurrencyForPDF(wantsTotal)} (${wantsPercentage}%)`);
    addIndentedText(`Status: ${wantsTotal <= wantsGoal ? 'Within Budget' : 'Over Budget'}`, 11, wantsTotal <= wantsGoal ? [46, 125, 50] : [231, 76, 60]);
    
    yPos += 5;

    // Savings analysis
    const savingsPercentage = cats.savings.percent;
    addText(`Savings (${savings}% Goal):`, 12, [0, 0, 0], true);
    addIndentedText(`Target: ${formatCurrencyForPDF(savingsGoal)}`);
    addIndentedText(`Actual: ${formatCurrencyForPDF(savingsTotal)} (${savingsPercentage}%)`);
    addIndentedText(`Status: ${savingsTotal >= savingsGoal ? 'Goal Achieved' : 'Below Goal'}`, 11, savingsTotal >= savingsGoal ? [46, 125, 50] : [231, 76, 60]);

    // Footer - Always at the bottom of the last page
    const totalPages = doc.internal.getNumberOfPages();
    for (let i = 1; i <= totalPages; i++) {
        doc.setPage(i);
        
        // Add page number
        doc.setFontSize(10);
        doc.setTextColor(128, 128, 128);
        doc.setFont("helvetica", "normal");
        doc.text(`Page ${i} of ${totalPages}`, 180, 285);
        
        // Add footer only on last page
        if (i === totalPages) {
            doc.setFontSize(10);
            doc.setTextColor(128, 128, 128);
            doc.text(`Generated on ${now.toLocaleDateString()} at ${now.toLocaleTimeString()}`, 20, 285);
            doc.text('Created with Monthly Budget Tracker by Avadhut Noola', 20, 295);
        }
    }

    // Save the PDF
    doc.save(`Budget-Report-${currentMonth}-${currentYear}.pdf`);
}
