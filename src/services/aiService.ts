import { Transaction } from "../types";

export function getSpendingAdvice(transactions: Transaction[], totalIncome: number, totalExpense: number) {
  if (transactions.length === 0) return "আপনার লেনদেন যোগ করা শুরু করুন যাতে আমি আপনাকে পরামর্শ দিতে পারি।";
  
  const balance = totalIncome - totalExpense;
  const savingsRate = totalIncome > 0 ? (balance / totalIncome) * 100 : 0;
  const expenseRatio = totalIncome > 0 ? (totalExpense / totalIncome) * 100 : 100;

  // Category analysis
  const categoryTotals: Record<string, number> = {};
  transactions.filter(t => t.type === 'expense').forEach(t => {
    categoryTotals[t.category] = (categoryTotals[t.category] || 0) + t.amount;
  });
  
  const sortedCategories = Object.entries(categoryTotals).sort((a, b) => b[1] - a[1]);
  const topCategory = sortedCategories[0];

  // Rule-based advice in Bangla
  if (expenseRatio > 100) {
    return "আপনার খরচ আয়ের চেয়ে বেশি হয়ে যাচ্ছে। অপ্রয়োজনীয় খরচ কমানোর চেষ্টা করুন এবং বাজেট মেনে চলুন।";
  }
  
  if (savingsRate > 40) {
    return "চমৎকার! আপনি আয়ের ৪০% এর বেশি সঞ্চয় করছেন। এই অভ্যাসটি আপনাকে ভবিষ্যতে অনেক সাহায্য করবে।";
  }

  if (topCategory && topCategory[0] === 'খাবার' && topCategory[1] > totalExpense * 0.4) {
    return "বাইরে খাওয়ার পেছনে আপনার বেশ খরচ হচ্ছে। বাসায় রান্না করার চেষ্টা করলে অনেক টাকা সাশ্রয় হবে।";
  }

  if (topCategory && topCategory[0] === 'শপিং' && topCategory[1] > totalExpense * 0.3) {
    return "শপিংয়ের পেছনে আপনার খরচের পরিমাণ বাড়ছে। কেনাকাটার আগে একটি তালিকা তৈরি করুন।";
  }

  if (expenseRatio > 80) {
    return "আপনি আয়ের ৮০% এর বেশি খরচ করে ফেলেছেন। মাসের বাকি দিনগুলোতে একটু সাবধানী হওয়া প্রয়োজন।";
  }

  if (savingsRate < 10 && totalIncome > 0) {
    return "আপনার সঞ্চয়ের হার বেশ কম। অন্তত ১০% সঞ্চয় করার লক্ষ্য নির্ধারণ করুন।";
  }

  return "আপনার লেনদেনগুলো নিয়মিত ট্র্যাক করুন এবং একটি নির্দিষ্ট বাজেট মেনে চলার চেষ্টা করুন।";
}
